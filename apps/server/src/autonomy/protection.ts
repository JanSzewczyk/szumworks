import { z } from "zod";
import type { Gh } from "#scheduler/github";

const RulesSchema = z.array(
  z.object({
    parameters: z.object({ required_status_checks: z.array(z.object({ context: z.string() })).optional() }).nullish(),
    type: z.string()
  })
);

const ClassicSchema = z.object({
  allow_deletions: z.object({ enabled: z.boolean() }).optional(),
  allow_force_pushes: z.object({ enabled: z.boolean() }).optional(),
  required_pull_request_reviews: z.unknown().optional(),
  required_status_checks: z
    .object({
      checks: z.array(z.object({ context: z.string() })).optional(),
      contexts: z.array(z.string()).optional()
    })
    .nullish()
});

type Answer<T> = { kind: "read"; value: T } | { kind: "absent" } | { kind: "unreadable" };

export type BranchRules = {
  /** Types of the rules in the repository's rulesets, and the older branch protection. */
  rules: Answer<z.infer<typeof RulesSchema>>;
  classic: Answer<z.infer<typeof ClassicSchema>>;
};

const NOT_FOUND = /HTTP 404/i;

/** A `gh api` read that tells what is not there from what could not be read. */
export async function readApi<T>(gh: Gh, path: string, schema: z.ZodType<T>): Promise<Answer<T>> {
  const [error, output] = await gh(["api", path]);
  if (error) return NOT_FOUND.test(error.message) ? { kind: "absent" } : { kind: "unreadable" };
  try {
    return { kind: "read", value: schema.parse(JSON.parse(output)) };
  } catch {
    return { kind: "unreadable" };
  }
}

export async function readBranchRules(gh: Gh, slug: string, branch: string): Promise<BranchRules> {
  const name = encodeURIComponent(branch);
  return {
    classic: await readApi(gh, `repos/${slug}/branches/${name}/protection`, ClassicSchema),
    rules: await readApi(gh, `repos/${slug}/rules/branches/${name}`, RulesSchema)
  };
}

/** Checks a change has to pass before it gets into the branch. Empty is not protected, and so is what is not known. */
export function requiredChecks({ classic, rules }: BranchRules): Array<string> {
  const own = classic.kind === "read" ? classic.value.required_status_checks : null;
  const older = [...(own?.contexts ?? []), ...(own?.checks ?? []).map(({ context }) => context)];
  const newer = (rules.kind === "read" ? rules.value : [])
    .filter(({ type }) => type === "required_status_checks")
    .flatMap(({ parameters }) => parameters?.required_status_checks ?? [])
    .map(({ context }) => context);
  return [...new Set([...older, ...newer])].sort((a, b) => a.localeCompare(b));
}
