import { ApiPath } from "@szumworks/shared/constants/api";
import { ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import { FlowInputSchema } from "@szumworks/shared/schemas/flow";
import { RunFlow } from "@szumworks/shared/types/flow";
import { type Context, Hono } from "hono";
import i18next from "i18next";
import { z } from "zod";
import { fail, readBody, reply } from "#catalog/routes";
import type { FlowRepository } from "#flows/repository";

const RestoreSchema = z.strictObject({ version: z.number().int().min(0) });

export function flowRoutes({ flows }: { flows: FlowRepository }): Hono {
  const app = new Hono();

  function flowOf(c: Context): RunFlow | null {
    return Object.values(RunFlow).find((flow) => flow === c.req.param("flow")) ?? null;
  }

  function unknown(c: Context) {
    return fail(c, new ServiceError(ServiceErrorCode.NOT_FOUND, i18next.t("errors:flow.unknownFlow")));
  }

  app.get(ApiPath.FLOWS, (c) => reply(c, flows.list()));

  app.put(`${ApiPath.FLOWS}/:flow`, async (c) => {
    const flow = flowOf(c);
    if (!flow) return unknown(c);
    const [error, input] = await readBody(c, FlowInputSchema);
    return error ? fail(c, error) : reply(c, flows.save(flow, input));
  });

  app.post(`${ApiPath.FLOWS}/:flow/restore`, async (c) => {
    const flow = flowOf(c);
    if (!flow) return unknown(c);
    const [error, input] = await readBody(c, RestoreSchema);
    return error ? fail(c, error) : reply(c, flows.restore(flow, input.version));
  });

  return app;
}
