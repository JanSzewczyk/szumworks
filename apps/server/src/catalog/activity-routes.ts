import { ApiPath } from "@szumworks/shared/constants/api";
import { Hono } from "hono";

import type { Activity } from "#catalog/activity";
import type { CatalogRepository } from "#catalog/repository";
import type { RepositoryDetailsReader } from "#catalog/repository-details";
import { fail, reply } from "#catalog/routes";

export type ActivityRoutesOptions = {
  activity: Activity;
  details: RepositoryDetailsReader;
  repository: CatalogRepository;
};

export function activityRoutes({ activity, details, repository }: ActivityRoutesOptions): Hono {
  const app = new Hono();

  app.get(ApiPath.PROJECTS_OVERVIEW, async (c) => reply(c, await activity.read()));

  app.get(`${ApiPath.PROJECTS}/:id/github`, async (c) => {
    const [projectError, project] = repository.find(c.req.param("id"));
    if (projectError) return fail(c, projectError);
    const [error, data] = await details.read(project.remoteUrl);
    /** `gh` missing or signed out is not a fault of the app; the reader has logged it. */
    return error ? c.json({ error: error.code, message: error.message }, 503) : c.json(data);
  });

  return app;
}
