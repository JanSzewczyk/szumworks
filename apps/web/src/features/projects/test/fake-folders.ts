import { ApiPath } from "@szumworks/shared/constants/api";
import { spyOn } from "storybook/test";

import { queryClient } from "~/lib/query-client";
import { HOME_LISTING, PROJECTS_LISTING, projectsFolder } from "./folder-data";

/** Answers the folder requests of a story, which never reaches the server. */
export function fakeFolders(): void {
  queryClient.clear();
  spyOn(window, "fetch").mockImplementation((input) => {
    const url = new URL(String(input), window.location.origin);
    if (url.pathname === ApiPath.PROJECTS_FOLDER) return Promise.resolve(Response.json(projectsFolder()));
    const path = url.searchParams.get("path");
    const listing = [HOME_LISTING, PROJECTS_LISTING].find(
      ({ folder }) => folder.path === path || folder.label === path
    );
    return Promise.resolve(
      listing ? Response.json(listing) : Response.json({ message: "There is no such folder" }, { status: 422 })
    );
  });
}
