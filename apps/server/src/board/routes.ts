import { ApiPath, TaskInputSchema } from "@szumworks/shared";
import { Hono } from "hono";

import { fail, readBody, reply } from "../catalog/routes.ts";
import type { TaskRepository } from "./repository.ts";

export function taskRoutes({ tasks }: { tasks: TaskRepository }): Hono {
  const app = new Hono();

  app.get(ApiPath.TASKS, (c) => reply(c, tasks.list()));

  app.post(ApiPath.TASKS, async (c) => {
    const [bodyError, input] = await readBody(c, TaskInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, tasks.create(input));
  });

  app.put(`${ApiPath.TASKS}/:id`, async (c) => {
    const [bodyError, input] = await readBody(c, TaskInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, tasks.update(c.req.param("id"), input));
  });

  app.delete(`${ApiPath.TASKS}/:id`, (c) => {
    const [error] = tasks.remove(c.req.param("id"));
    return error ? fail(c, error) : c.json({ removed: true });
  });

  return app;
}
