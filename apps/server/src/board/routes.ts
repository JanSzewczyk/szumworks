import { ApiPath, PublishSchema, ServiceError, ServiceErrorCode, TaskInputSchema } from "@szumworks/shared";
import { Hono } from "hono";

import { fail, readBody, reply } from "../catalog/routes.ts";
import type { TaskRepository } from "./repository.ts";
import type { BoardSync } from "./sync.ts";

export function taskRoutes({ tasks, board }: { tasks: TaskRepository; board: BoardSync }): Hono {
  const app = new Hono();

  app.get(ApiPath.TASKS, (c) => reply(c, tasks.list()));

  app.post(ApiPath.TASKS, async (c) => {
    const [bodyError, input] = await readBody(c, TaskInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, tasks.create(input));
  });

  app.put(`${ApiPath.TASKS}/:id`, async (c) => {
    const [bodyError, input] = await readBody(c, TaskInputSchema);
    if (bodyError) return fail(c, bodyError);
    const id = c.req.param("id");
    /** When the caller says what it saw, a change made in the meantime is not overwritten. */
    const seen = c.req.query("seen");
    const current = tasks.list()[1]?.find((task) => task.id === id);
    if (seen && current && current.updatedAt !== seen) {
      const message = "Zadanie zmieniło się w tym czasie. Zamknij panel i otwórz je ponownie.";
      return fail(c, new ServiceError(ServiceErrorCode.ALREADY_EXISTS, message));
    }
    if (input.localOnly && board.published(id)) {
      const message = "To zadanie jest już publicznym issue";
      return fail(c, new ServiceError(ServiceErrorCode.VALIDATION, message));
    }
    return reply(c, tasks.update(id, input));
  });

  app.delete(`${ApiPath.TASKS}/:id`, (c) => {
    const [error] = tasks.remove(c.req.param("id"));
    return error ? fail(c, error) : c.json({ removed: true });
  });

  app.get(`${ApiPath.TASKS}/:id/card`, (c) => reply(c, board.card(c.req.param("id"))));

  app.post(`${ApiPath.TASKS}/:id/issue`, async (c) => {
    const id = c.req.param("id");
    const [bodyError, shown] = await readBody(c, PublishSchema);
    if (bodyError) return fail(c, bodyError);
    const [error] = await board.publish(id, shown);
    return error ? fail(c, error) : reply(c, board.card(id));
  });

  app.get(ApiPath.BOARD, (c) => c.json(board.status()));

  app.post(ApiPath.BOARD, async (c) => reply(c, await board.connect()));

  app.post(`${ApiPath.BOARD}/sync`, async (c) => c.json(await board.sync()));

  app.delete(ApiPath.BOARD, async (c) => c.json(await board.disconnect()));

  return app;
}
