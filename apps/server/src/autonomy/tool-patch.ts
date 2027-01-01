import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { ToolPatch } from "@szumworks/shared/schemas/autonomy";
import { z } from "zod";
import { git } from "#catalog/git";

const MANIFEST = "package.json";
const LOCK = "package-lock.json";

/** The one version of the lock file whose whole content is in `packages`. */
const LOCK_VERSION = 3;

const ObjectSchema = z.record(z.string(), z.unknown());
const LockSchema = ObjectSchema.and(
  z.object({ lockfileVersion: z.literal(LOCK_VERSION), packages: z.record(z.string(), ObjectSchema) })
);

type Json = Record<string, unknown>;

/** What a new patch version may say differently about itself. Anything else, such as an install script, is new. */
const OWN_TO_A_VERSION = new Set([
  "bin",
  "dependencies",
  "deprecated",
  "engines",
  "funding",
  "integrity",
  "license",
  "optionalDependencies",
  "peerDependencies",
  "peerDependenciesMeta",
  "resolved",
  "version"
]);

export type FilePair = { file: string; before: string; after: string };

/** Three plain numbers. A pre-release, a tag, an address or an alias is nothing this class knows. */
function numbersOf(version: unknown): [string, number] | null {
  const match = typeof version === "string" ? /^(\d+\.\d+)\.(\d+)$/.exec(version) : null;
  return match ? [match[1] ?? "", Number(match[2])] : null;
}

function isPatchStep(before: unknown, after: unknown): boolean {
  const [from, to] = [numbersOf(before), numbersOf(after)];
  return from !== null && to !== null && from[0] === to[0] && to[1] > from[1];
}

function isSpecStep(before: unknown, after: unknown): boolean {
  if (typeof before !== "string" || typeof after !== "string") return false;
  const [from = "", to = ""] = [before, after].map((spec) => /^[\^~]?/.exec(spec)?.[0]);
  return from === to && isPatchStep(before.slice(from.length), after.slice(to.length));
}

function without(value: Json, keys: ReadonlySet<string>): Json {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.has(key)));
}

function hasSameKeys(a: Json, b: Json): boolean {
  return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((key) => Object.hasOwn(b, key));
}

const DEV_ONLY = new Set(["devDependencies"]);

/** Nothing but newer patches in `devDependencies`, with no package added and none taken away. */
function isManifestPatch(before: Json, after: Json): boolean {
  if (!isDeepStrictEqual(without(before, DEV_ONLY), without(after, DEV_ONLY))) return false;
  const old = ObjectSchema.safeParse(before.devDependencies ?? {}).data;
  const fresh = ObjectSchema.safeParse(after.devDependencies ?? {}).data;
  if (!(old && fresh) || !hasSameKeys(old, fresh)) return false;
  return Object.entries(old).every(([name, spec]) => spec === fresh[name] || isSpecStep(spec, fresh[name]));
}

/** From the same place in the registry, with a checksum of its own. */
function isSameSource(before: Json, after: Json): boolean {
  const { integrity, resolved, version } = before;
  if (typeof resolved !== "string" || typeof version !== "string" || !resolved.startsWith("https://")) return false;
  const expected = resolved.replaceAll(version, String(after.version));
  const isSealed = typeof after.integrity === "string" && after.integrity.startsWith("sha512-");
  return after.resolved === expected && isSealed && after.integrity !== integrity;
}

/** A package the app itself never loads, one patch or more further. */
function toolPatchOf(key: string, before: Json, after: Json): ToolPatch | null {
  const isTool = before.dev === true && after.dev === true;
  const isSame = isDeepStrictEqual(without(before, OWN_TO_A_VERSION), without(after, OWN_TO_A_VERSION));
  if (!(isTool && isSame && isPatchStep(before.version, after.version) && isSameSource(before, after))) return null;
  const name = key.slice(key.lastIndexOf("node_modules/") + "node_modules/".length);
  return { from: String(before.version), name, to: String(after.version) };
}

function parsed<T>(schema: z.ZodType<T>, text: string): T | null {
  try {
    return schema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

/** The installed packages of one lock file that moved, or `null` when it holds anything else than that. */
function lockPatches({ after: afterText, before: beforeText, file }: FilePair, manifests: ReadonlyMap<string, Json>) {
  const before = parsed(LockSchema, beforeText);
  const after = parsed(LockSchema, afterText);
  if (!(before && after)) return null;
  const packages = new Set(["packages"]);
  if (!isDeepStrictEqual(without(before, packages), without(after, packages))) return null;
  const [old, fresh] = [before.packages, after.packages];
  if (!hasSameKeys(old, fresh)) return null;

  const patches: Array<ToolPatch> = [];
  const described = new Set<string>();
  for (const [key, entry] of Object.entries(old)) {
    const next = fresh[key] ?? {};
    if (!key.includes("node_modules/")) {
      /** The lock's copy of a manifest says the same as the manifest, or the two would install different things. */
      const manifest = manifests.get(path.posix.join(path.posix.dirname(file), key, MANIFEST));
      if (manifest) described.add(path.posix.join(path.posix.dirname(file), key, MANIFEST));
      const isCopy = isDeepStrictEqual(next.devDependencies ?? {}, manifest?.devDependencies ?? {});
      if (manifest && !isCopy) return null;
      if (!isDeepStrictEqual(entry, next) && !(manifest && isManifestPatch(entry, next))) return null;
      continue;
    }
    if (isDeepStrictEqual(entry, next)) continue;
    const patch = toolPatchOf(key, entry, next);
    if (!patch) return null;
    patches.push(patch);
  }
  return { described, patches };
}

/**
 * The one class of change that can be merged without the user: newer patch versions of development tools, and nothing
 * beside them. Read from the files themselves. Whatever it does not recognise, other package managers too, is not in
 * the class.
 */
export function toolPatchesOf(pairs: ReadonlyArray<FilePair>): Array<ToolPatch> | null {
  const manifests = new Map<string, Json>();
  const locks: Array<FilePair> = [];
  for (const pair of pairs) {
    const name = path.posix.basename(pair.file);
    if (name === LOCK) locks.push(pair);
    else if (name === MANIFEST) {
      const [before, after] = [parsed(ObjectSchema, pair.before), parsed(ObjectSchema, pair.after)];
      if (!(before && after && isManifestPatch(before, after))) return null;
      manifests.set(pair.file, after);
    } else return null;
  }
  const described = new Set<string>();
  const patches: Array<ToolPatch> = [];
  for (const lock of locks) {
    const found = lockPatches(lock, manifests);
    if (!found) return null;
    for (const file of found.described) described.add(file);
    patches.push(...found.patches);
  }
  const areDescribed = [...manifests.keys()].every((file) => described.has(file));
  return areDescribed && patches.length > 0 ? patches : null;
}

/** An ordinary file that was there before and is there after: no link, no new right to run it. */
const PLAIN_CHANGE = /^:100644 100644 [0-9a-f]+ [0-9a-f]+ M$/;

/** The change between two commits, or `null` when it is anything but the class. A failed read is that too. */
export async function readToolPatches(
  folder: string,
  base: string,
  head: string
): Promise<{ files: Array<string>; patches: Array<ToolPatch> } | null> {
  const [error, output] = await git(folder, ["diff", "--raw", "--no-renames", "-z", base, head]);
  if (error) return null;
  const parts = output.split("\0").filter(Boolean);
  const files: Array<string> = [];
  for (let index = 0; index < parts.length; index += 2) {
    const file = parts[index + 1];
    if (!file || !PLAIN_CHANGE.test(parts[index]?.trim() ?? "")) return null;
    const name = path.posix.basename(file);
    if (name !== MANIFEST && name !== LOCK) return null;
    files.push(file);
  }
  const pairs: Array<FilePair> = [];
  for (const file of files) {
    const [beforeError, before] = await git(folder, ["show", `${base}:${file}`]);
    const [afterError, after] = await git(folder, ["show", `${head}:${file}`]);
    if (beforeError || afterError) return null;
    pairs.push({ after, before, file });
  }
  const patches = toolPatchesOf(pairs);
  return patches ? { files, patches } : null;
}
