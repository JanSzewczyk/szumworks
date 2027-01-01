import { ApiPath } from "@szumworks/shared/constants/api";
import { ContainerSettingsSchema } from "@szumworks/shared/schemas/container";
import { Hono } from "hono";
import { fail, readBody, reply } from "#catalog/routes";
import type { Containers } from "#container/containers";

export function containerRoutes({ containers }: { containers: Containers }): Hono {
  const app = new Hono();

  app.get(ApiPath.CONTAINER, async (c) => reply(c, await containers.state()));

  app.put(ApiPath.CONTAINER, async (c) => {
    const [bodyError, input] = await readBody(c, ContainerSettingsSchema);
    if (bodyError) return fail(c, bodyError);
    const [error] = containers.configure(input);
    return error ? fail(c, error) : reply(c, await containers.state());
  });

  return app;
}
