import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import {
  type FolderListing,
  FolderListingSchema,
  type ProjectsFolder,
  ProjectsFolderSchema
} from "@szumworks/shared/schemas/folder";

import { request } from "~/lib/request";

export function listFolders(path: string, signal?: AbortSignal): Promise<Result<FolderListing>> {
  return request(
    "Folders",
    `${ApiPath.FOLDERS}?path=${encodeURIComponent(path)}`,
    (body) => FolderListingSchema.parse(body),
    { signal }
  );
}

export function getProjectsFolder(signal?: AbortSignal): Promise<Result<ProjectsFolder>> {
  return request("Projects folder", ApiPath.PROJECTS_FOLDER, (body) => ProjectsFolderSchema.parse(body), { signal });
}

export function saveProjectsFolder(path: string): Promise<Result<ProjectsFolder>> {
  return request("Projects folder", ApiPath.PROJECTS_FOLDER, (body) => ProjectsFolderSchema.parse(body), {
    body: { path },
    method: "PUT"
  });
}
