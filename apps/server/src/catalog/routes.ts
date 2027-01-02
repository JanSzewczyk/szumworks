import { getLogger } from "@logtape/logtape";
import { ApiPath } from "@szumworks/shared/constants/api";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import { ProfileSchema } from "@szumworks/shared/schemas/profile";
import {
  CloneRequestSchema,
  type Project,
  ProjectInputSchema,
  ScanRequestSchema
} from "@szumworks/shared/schemas/project";
import { type Context, Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { z } from "zod";

import type { GateRunner } from "#catalog/gate";
import { originUrl } from "#catalog/git";
import type { CatalogRepository } from "#catalog/repository";
import type { Scanner } from "#catalog/scanner";
import { cloneRepository, locateRepository } from "#catalog/source";

const log = getLogger(["app", "catalog", "api"]);

const STATUS_BY_CODE: Partial<Record<ServiceErrorCode, ContentfulStatusCode>> = {
  [ServiceErrorCode.NOT_FOUND]: 404,
  [ServiceErrorCode.ALREADY_EXISTS]: 409,
  [ServiceErrorCode.PERMISSION_DENIED]: 403,
  [ServiceErrorCode.VALIDATION]: 422
};

/** The one place a catalog error is logged and turned into a response. */
export function fail(c: Context, error: ServiceError) {
  const status = STATUS_BY_CODE[error.code] ?? 500;
  const properties = { error, errorCode: error.code, isRetryable: error.isRetryable, path: c.req.path };
  if (status === 500) log.error("Catalog request failed", properties);
  else log.warn("Catalog request refused", properties);
  return c.json({ error: error.code, message: error.message }, status);
}

export function reply<T>(c: Context, [error, data]: Result<T>) {
  return error ? fail(c, error) : c.json(data as object);
}

export async function readBody<T>(c: Context, schema: z.ZodType<T>): Promise<Result<T>> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (parsed.success) return [null, parsed.data];
  const message = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
  return [new ServiceError(ServiceErrorCode.VALIDATION, message), null];
}

export type CatalogRoutesOptions = {
  repository: CatalogRepository;
  gate: GateRunner;
  scanner: Pick<Scanner, "scan">;
  onProjectCreated?(project: Project): void;
};

export function catalogRoutes({ repository, gate, scanner, onProjectCreated }: CatalogRoutesOptions): Hono {
  const app = new Hono();

  app.get(ApiPath.PROJECTS, (c) => reply(c, repository.list()));

  app.post(ApiPath.PROJECT_SCAN, async (c) => {
    const [bodyError, body] = await readBody(c, ScanRequestSchema);
    if (bodyError) return fail(c, bodyError);
    const [projectError, project] = body.projectId ? repository.find(body.projectId) : [null, null];
    if (projectError) return fail(c, projectError);
    /** Aborted when the page that asked is gone: nobody waits for the answer, so nobody pays for it. */
    return reply(c, await scanner.scan(body.path, { branch: body.branch, project, signal: c.req.raw.signal }));
  });

  app.post(ApiPath.PROJECT_CLONE, async (c) => {
    const [bodyError, body] = await readBody(c, CloneRequestSchema);
    if (bodyError) return fail(c, bodyError);
    const [cloneError, root] = await cloneRepository(body.url, body.targetPath);
    if (cloneError) return fail(c, cloneError);
    return reply(c, await scanner.scan(root, { signal: c.req.raw.signal }));
  });

  app.post(ApiPath.PROJECTS, async (c) => {
    const [bodyError, input] = await readBody(c, ProjectInputSchema);
    if (bodyError) return fail(c, bodyError);
    const [locateError, root] = await locateRepository(input.path);
    if (locateError) return fail(c, locateError);
    const [createError, project] = repository.create({ ...input, path: root }, await originUrl(root));
    if (createError) return fail(c, createError);
    onProjectCreated?.(project);
    return c.json(project);
  });

  app.get(`${ApiPath.PROJECTS}/:id`, (c) => {
    const [projectError, project] = repository.find(c.req.param("id"));
    if (projectError) return fail(c, projectError);
    const [runError, latestRun] = repository.latestRun(project.id);
    if (runError) return fail(c, runError);
    return c.json({ latestRun, project });
  });

  app.put(`${ApiPath.PROJECTS}/:id`, async (c) => {
    const [bodyError, input] = await readBody(c, ProjectInputSchema);
    if (bodyError) return fail(c, bodyError);
    const [currentError, current] = repository.find(c.req.param("id"));
    if (currentError) return fail(c, currentError);

    /** A missing folder may stay as it is, so the project can still be edited or switched off. */
    if (input.path === current.path) return reply(c, repository.update(current.id, input, current.remoteUrl));
    const [locateError, root] = await locateRepository(input.path);
    if (locateError) return fail(c, locateError);
    return reply(c, repository.update(current.id, { ...input, path: root }, await originUrl(root)));
  });

  app.delete(`${ApiPath.PROJECTS}/:id`, async (c) => {
    const id = c.req.param("id");
    await gate.wait(id);
    const [error] = repository.remove(id);
    return error ? fail(c, error) : c.json({ removed: true });
  });

  app.get(`${ApiPath.PROJECTS}/:id/gate-runs`, (c) => {
    const [projectError, project] = repository.find(c.req.param("id"));
    if (projectError) return fail(c, projectError);
    return reply(c, repository.history(project.id));
  });

  app.post(`${ApiPath.PROJECTS}/:id/gate-runs`, async (c) => {
    const [projectError, project] = repository.find(c.req.param("id"));
    if (projectError) return fail(c, projectError);
    return reply(c, await gate.start(project));
  });

  app.get(ApiPath.PROFILES, (c) => reply(c, repository.profiles()));

  app.put(`${ApiPath.PROFILES}/:id`, async (c) => {
    const [bodyError, profile] = await readBody(c, ProfileSchema);
    if (bodyError) return fail(c, bodyError);
    return reply(c, repository.saveProfile({ ...profile, id: c.req.param("id") }));
  });

  return app;
}
