import { ApiPath } from "@szumworks/shared/constants/api";
import { WorkOrderSchema } from "@szumworks/shared/schemas/work";
import { Hono } from "hono";

import { fail, readBody, reply } from "#catalog/routes";
import type { WorkService } from "#work/work";

export function workRoutes({ work }: { work: WorkService }): Hono {
  const app = new Hono();

  app.get(ApiPath.WORK, (c) => reply(c, work.list()));

  app.put(`${ApiPath.WORK}/order`, async (c) => {
    const [error, order] = await readBody(c, WorkOrderSchema);
    return error ? fail(c, error) : reply(c, work.reorder(order.keys));
  });

  return app;
}
