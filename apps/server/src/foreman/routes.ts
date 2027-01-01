import { ApiPath } from "@szumworks/shared/constants/api";
import { ROUTINE_KINDS } from "@szumworks/shared/constants/routine";
import { ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import { FactoryLimitsSchema, FactorySwitchSchema, ServiceSchema } from "@szumworks/shared/schemas/factory";
import { RoutineSettingsSchema } from "@szumworks/shared/schemas/routine";
import type { RoutineKind } from "@szumworks/shared/types/routine";
import { type Context, Hono } from "hono";
import i18next from "i18next";
import { fail, readBody, reply } from "#catalog/routes";
import type { Foreman } from "#foreman/foreman";

function unknownKind(c: Context) {
  return fail(c, new ServiceError(ServiceErrorCode.NOT_FOUND, i18next.t("errors:noRoutine")));
}

function isKind(value: string): value is RoutineKind {
  return (ROUTINE_KINDS as ReadonlyArray<string>).includes(value);
}

export function factoryRoutes({ foreman }: { foreman: Foreman }): Hono {
  const app = new Hono();
  const routinePath = `${ApiPath.PROJECTS}/:id/routines/:kind` as const;

  app.get(ApiPath.FACTORY, (c) => reply(c, foreman.state()));

  app.put(`${ApiPath.FACTORY}/switch`, async (c) => {
    const [bodyError, input] = await readBody(c, FactorySwitchSchema);
    return bodyError ? fail(c, bodyError) : reply(c, foreman.switchTo(input.enabled));
  });

  app.put(`${ApiPath.FACTORY}/limits`, async (c) => {
    const [bodyError, limits] = await readBody(c, FactoryLimitsSchema);
    return bodyError ? fail(c, bodyError) : reply(c, foreman.saveLimits(limits));
  });

  app.put(`${ApiPath.PROJECTS}/:id/service`, async (c) => {
    const [bodyError, service] = await readBody(c, ServiceSchema);
    return bodyError ? fail(c, bodyError) : reply(c, foreman.serve(c.req.param("id"), service));
  });

  app.get(ApiPath.ROUTINES, (c) => reply(c, foreman.listRoutines()));

  app.put(routinePath, async (c) => {
    const kind = c.req.param("kind");
    if (!isKind(kind)) return unknownKind(c);
    const [bodyError, settings] = await readBody(c, RoutineSettingsSchema);
    return bodyError ? fail(c, bodyError) : reply(c, foreman.configure(c.req.param("id"), kind, settings));
  });

  app.post(`${routinePath}/run`, async (c) => {
    const kind = c.req.param("kind");
    return isKind(kind) ? reply(c, await foreman.runNow(c.req.param("id"), kind)) : unknownKind(c);
  });

  return app;
}
