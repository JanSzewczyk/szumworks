import { ApiPath } from "@szumworks/shared/constants/api";
import { Hono } from "hono";

import { reply } from "#catalog/routes";
import type { WorkService } from "#work/work";

export function workRoutes({ work }: { work: WorkService }): Hono {
  return new Hono().get(ApiPath.WORK, (c) => reply(c, work.list()));
}
