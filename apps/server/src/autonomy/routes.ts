import { ApiPath } from "@szumworks/shared/constants/api";
import { AutonomySwitchSchema, ProjectAutonomyInputSchema } from "@szumworks/shared/schemas/autonomy";
import { Hono } from "hono";
import type { AutonomyService } from "#autonomy/autonomy";
import { fail, readBody, reply } from "#catalog/routes";

export function autonomyRoutes({ autonomy }: { autonomy: AutonomyService }): Hono {
  const app = new Hono();

  app.get(ApiPath.AUTONOMY, async (c) => reply(c, await autonomy.state()));

  app.put(`${ApiPath.AUTONOMY}/switch`, async (c) => {
    const [error, input] = await readBody(c, AutonomySwitchSchema);
    return error ? fail(c, error) : reply(c, autonomy.switchTo(input.isAllowed));
  });

  app.put(`${ApiPath.AUTONOMY}/projects/:id`, async (c) => {
    const [error, input] = await readBody(c, ProjectAutonomyInputSchema);
    return error ? fail(c, error) : reply(c, await autonomy.configure(c.req.param("id"), input));
  });

  return app;
}
