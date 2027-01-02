import type { FolderEntry, FolderListing, ProjectsFolder } from "@szumworks/shared/schemas/folder";

function folderEntry(name: string, values: Partial<FolderEntry> = {}): FolderEntry {
  return {
    added: false,
    changedAt: null,
    label: `~/Projects/${name}`,
    name,
    path: `/home/jan/Projects/${name}`,
    repository: true,
    ...values
  };
}

const HOME = { label: "~", name: "~", path: "/home/jan" };
const PROJECTS = { label: "~/Projects", name: "Projects", path: "/home/jan/Projects" };

export const HOME_LISTING: FolderListing = {
  folder: { label: HOME.label, path: HOME.path },
  folders: [
    folderEntry("Documents", { label: "~/Documents", path: "/home/jan/Documents", repository: false }),
    folderEntry("Projects", { label: PROJECTS.label, path: PROJECTS.path, repository: false })
  ],
  trail: [HOME]
};

export const PROJECTS_LISTING: FolderListing = {
  folder: { label: PROJECTS.label, path: PROJECTS.path },
  folders: [
    folderEntry("notes", { repository: false }),
    folderEntry("blog", { changedAt: "2025-09-14T10:00:00.000Z" }),
    folderEntry("craft-flow", { added: true, changedAt: "2025-09-10T10:00:00.000Z" })
  ],
  trail: [HOME, PROJECTS]
};

export function projectsFolder(values: Partial<ProjectsFolder> = {}): ProjectsFolder {
  return {
    added: 1,
    folder: { label: PROJECTS.label, path: PROJECTS.path },
    missing: false,
    repositories: [
      folderEntry("form-lens", { changedAt: "2025-03-02T10:00:00.000Z" }),
      folderEntry("form-lens-api", { changedAt: "2025-02-12T10:00:00.000Z" }),
      folderEntry("blog", { changedAt: "2025-01-14T10:00:00.000Z" })
    ],
    ...values
  };
}
