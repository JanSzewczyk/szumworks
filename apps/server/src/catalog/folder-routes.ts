import { ApiPath } from "@szumworks/shared/constants/api";
import { ProjectsFolderInputSchema } from "@szumworks/shared/schemas/folder";
import { Hono } from "hono";

import type { Folders } from "#catalog/folders";
import { fail, readBody, reply } from "#catalog/routes";

export function folderRoutes({ folders }: { folders: Folders }): Hono {
  const app = new Hono();

  app.get(ApiPath.FOLDERS, (c) => reply(c, folders.browse(c.req.query("path") ?? "~")));

  app.get(ApiPath.PROJECTS_FOLDER, (c) => reply(c, folders.projectsFolder()));

  app.put(ApiPath.PROJECTS_FOLDER, async (c) => {
    const [bodyError, body] = await readBody(c, ProjectsFolderInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, folders.saveProjectsFolder(body.path));
  });

  return app;
}
