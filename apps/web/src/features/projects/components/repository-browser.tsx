import type { Folder } from "@szumworks/shared/schemas/folder";
import * as React from "react";

import { useFolder } from "../queries/use-folder";
import { FolderBrowser } from "./folder-browser";

type RepositoryBrowserProps = {
  /** Where to open. */
  start: string;
  /** What the search field holds: the repository it names is the chosen one. */
  query: string;
  onSelect(folder: Folder): void;
};

/** The folder browser of the wizard, reading the folder it is in. */
export function RepositoryBrowser({ start, query, onSelect }: RepositoryBrowserProps) {
  const [path, setPath] = React.useState(start);
  const folder = useFolder(path);
  const listing = folder.error ? undefined : folder.data;
  const selected = listing?.folders.find((entry) => entry.label === query || entry.path === query)?.path ?? null;

  return (
    <FolderBrowser
      error={folder.error?.message ?? null}
      listing={listing}
      mode="repository"
      onOpen={setPath}
      onSelect={onSelect}
      selected={selected}
    />
  );
}
