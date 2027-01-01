import { ApiPath } from "@szumworks/shared/constants/api";
import { DiscoverySettingsSchema, ImprovementAnswerSchema } from "@szumworks/shared/schemas/improvement";
import { Hono } from "hono";
import { fail, readBody, reply } from "#catalog/routes";
import type { DiscoveryRepository } from "#discovery/repository";

export function discoveryRoutes({ discovery }: { discovery: DiscoveryRepository }): Hono {
  const app = new Hono();

  app.get(ApiPath.IMPROVEMENTS, (c) => reply(c, discovery.list()));

  app.post(`${ApiPath.IMPROVEMENTS}/:id/answer`, async (c) => {
    const [error, input] = await readBody(c, ImprovementAnswerSchema);
    return error ? fail(c, error) : reply(c, discovery.answer(c.req.param("id"), input.isAccepted));
  });

  app.get(ApiPath.DISCOVERY, (c) => reply(c, discovery.settings()));

  app.put(`${ApiPath.DISCOVERY}/:id`, async (c) => {
    const [error, input] = await readBody(c, DiscoverySettingsSchema);
    return error ? fail(c, error) : reply(c, discovery.configure(c.req.param("id"), input));
  });

  return app;
}
