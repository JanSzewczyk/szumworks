import { ApiPath } from "@szumworks/shared/constants/api";
import { CHECK_KINDS } from "@szumworks/shared/constants/check";
import { ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import { CheckSettingsSchema, GuardInputSchema } from "@szumworks/shared/schemas/check";
import type { CheckKind } from "@szumworks/shared/types/check";
import { type Context, Hono } from "hono";
import i18next from "i18next";

import { fail, readBody, reply } from "#catalog/routes";
import type { Scheduler } from "#scheduler/scheduler";

function unknownKind(c: Context) {
  return fail(c, new ServiceError(ServiceErrorCode.NOT_FOUND, i18next.t("errors:noCheck")));
}

function isKind(value: string): value is CheckKind {
  return (CHECK_KINDS as ReadonlyArray<string>).includes(value);
}

export function checkRoutes({ scheduler }: { scheduler: Scheduler }): Hono {
  const app = new Hono();
  const checkPath = `${ApiPath.PROJECTS}/:id/checks/:kind` as const;

  app.get(ApiPath.CHECKS, (c) => reply(c, scheduler.list()));

  app.put(`${ApiPath.PROJECTS}/:id/guard`, async (c) => {
    const [bodyError, input] = await readBody(c, GuardInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, scheduler.guard(c.req.param("id"), input.enabled));
  });

  app.put(checkPath, async (c) => {
    const kind = c.req.param("kind");
    if (!isKind(kind)) return unknownKind(c);
    const [bodyError, input] = await readBody(c, CheckSettingsSchema);
    return bodyError ? fail(c, bodyError) : reply(c, scheduler.configure(c.req.param("id"), kind, input));
  });

  app.post(`${checkPath}/run`, (c) => {
    const kind = c.req.param("kind");
    return isKind(kind) ? reply(c, scheduler.runNow(c.req.param("id"), kind)) : unknownKind(c);
  });

  return app;
}
