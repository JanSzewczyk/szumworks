import type { AgentCatalog } from "@szumworks/shared/agent-catalog";
import { type VariantInput, VariantKind } from "@szumworks/shared/evaluation";
import { BaseKind, type MemberBase, type MemberModel } from "@szumworks/shared/team";

/** A variant as the form holds it: empty means unchanged. */
export type VariantValues = {
  kind: Exclude<VariantKind, "current">;
  memberId: string;
  /** `kind:name` of an agent or a skill. */
  base: string;
  description: string | null;
  model: string;
  version: string;
};

export const NEW_VARIANT: VariantValues = {
  base: "",
  description: null,
  kind: VariantKind.MEMBER,
  memberId: "",
  model: "",
  version: ""
};

export function baseOptions(catalog: AgentCatalog): Array<{ label: string; value: string }> {
  const entries = catalog.entries.filter((entry) => entry.kind === BaseKind.AGENT || entry.kind === BaseKind.SKILL);
  const values = [...new Set(entries.map((entry) => `${entry.kind}:${entry.name}`))];
  return values.map((value) => ({ label: value.slice(value.indexOf(":") + 1), value }));
}

function toBase(value: string): MemberBase {
  const colon = value.indexOf(":");
  return { kind: value.slice(0, colon) as MemberBase["kind"], ref: value.slice(colon + 1) };
}

export function toVariantInput({ kind, memberId, base, description, model, version }: VariantValues): VariantInput {
  if (kind === VariantKind.NO_TESTER) return { kind };
  if (kind === VariantKind.VERSION) return { kind, memberId, version: Number(version) };
  return {
    kind: VariantKind.MEMBER,
    memberId,
    ...(base ? { base: toBase(base) } : {}),
    ...(description === null ? {} : { description }),
    ...(model ? { model: model as MemberModel } : {})
  };
}
