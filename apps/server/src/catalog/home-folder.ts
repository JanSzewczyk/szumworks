import { realpathSync } from "node:fs";
import path from "node:path";

export function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/** The path with links resolved and the file system's own letter case, or `null` when there is nothing there. */
export function realPath(target: string): string | null {
  try {
    return realpathSync.native(target);
  } catch {
    return null;
  }
}

export function homeRoot(home: string): string {
  return realPath(home) ?? path.resolve(home);
}

/** A folder as shown: from the home folder when it is inside, else the whole path. */
export function folderLabel(root: string, folder: string): string {
  if (!isInside(root, folder)) return folder;
  const relative = path.relative(root, folder);
  return relative ? `~/${relative}` : "~";
}
