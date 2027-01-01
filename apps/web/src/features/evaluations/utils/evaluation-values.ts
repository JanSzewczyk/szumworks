import { EVALUATED_FLOWS } from "@szumworks/shared/constants/evaluation";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { VariantInput } from "@szumworks/shared/schemas/evaluation";
import type { MemberBase } from "@szumworks/shared/schemas/team";
import { VariantKind } from "@szumworks/shared/types/evaluation";
import { BaseKind, type MemberModel } from "@szumworks/shared/types/team";

/** A variant as the form holds it: empty means unchanged. */
export type VariantValues = {
  kind: Exclude<VariantKind, "current">;
  memberId: string;
  /** `kind:name` of an agent or a skill. */
  base: string;
  description: string | null;
  /** One of the flows a case can go through. */
  flow: (typeof EVALUATED_FLOWS)[number];
  model: string;
  version: string;
};

export const NEW_VARIANT: VariantValues = {
  base: "",
  description: null,
  flow: EVALUATED_FLOWS[0],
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

export function toVariantInput({
  kind,
  memberId,
  base,
  description,
  flow,
  model,
  version
}: VariantValues): VariantInput {
  if (kind === VariantKind.NO_TESTER) return { kind };
  if (kind === VariantKind.FLOW) return { flow, kind, version: Number(version) };
  if (kind === VariantKind.VERSION) return { kind, memberId, version: Number(version) };
  return {
    kind: VariantKind.MEMBER,
    memberId,
    ...(base ? { base: toBase(base) } : {}),
    ...(description === null ? {} : { description }),
    ...(model ? { model: model as MemberModel } : {})
  };
}
