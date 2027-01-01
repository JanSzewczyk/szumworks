import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import type { VariantInput } from "@szumworks/shared/schemas/evaluation";
import type { FlowContent, FlowPlan } from "@szumworks/shared/schemas/flow";
import type { ConfigVersion } from "@szumworks/shared/schemas/run";
import type { Member, MemberInput, MemberSettings } from "@szumworks/shared/schemas/team";
import { VariantKind } from "@szumworks/shared/types/evaluation";
import { MemberRole } from "@szumworks/shared/types/team";
import { configChanges } from "@szumworks/shared/utils/config-change";
import { builtInContent, isSameContent } from "@szumworks/shared/utils/flow";
import i18next from "i18next";
import type { FlowSwitch, MemberSwitch, VariantFlow, VariantRecord } from "#evals/records";
import { inputWith, memberInput, type Snapshot } from "#team/versions";

function refusal(message: string): [ServiceError, null] {
  return [new ServiceError(ServiceErrorCode.VALIDATION, message), null];
}

function isTester({ enabled, settings }: Member): boolean {
  return enabled && settings.role === MemberRole.TESTER;
}

function changed(member: Member, { scope, settings }: Snapshot): Member {
  return { ...member, scope, settings };
}

/** The team with the one thing a variant changes. */
function teamWith(
  members: ReadonlyArray<Member>,
  input: VariantInput,
  snapshotOf: (memberId: string, version: number) => Result<Snapshot>
): Result<Array<Member>> {
  if (input.kind === VariantKind.CURRENT || input.kind === VariantKind.FLOW) return [null, [...members]];
  if (input.kind === VariantKind.NO_TESTER) {
    if (!members.some(isTester)) return refusal(i18next.t("errors:noTesterToLeaveOut"));
    return [null, members.map((member) => (isTester(member) ? { ...member, enabled: false } : member))];
  }
  const member = members.find((item) => item.id === input.memberId);
  if (!member?.enabled) return refusal(i18next.t("errors:variantMember"));
  if (input.kind === VariantKind.VERSION) {
    const [error, snapshot] = snapshotOf(member.id, input.version);
    if (error) return [error, null];
    return [null, members.map((item) => (item === member ? changed(member, snapshot) : item))];
  }
  const { base, description, model } = input;
  const settings: MemberSettings = {
    ...member.settings,
    ...(base ? { base } : {}),
    ...(description === undefined ? {} : { description }),
    ...(model ? { model } : {})
  };
  return [null, members.map((item) => (item === member ? changed(member, { scope: member.scope, settings }) : item))];
}

function flowsWith(
  flows: ReadonlyArray<VariantFlow>,
  input: VariantInput,
  planOf: (flow: VariantFlow["flow"], version: number) => Result<FlowPlan | null>
): Result<Array<VariantFlow>> {
  if (input.kind !== VariantKind.FLOW) return [null, [...flows]];
  const [error, flowPlan] = planOf(input.flow, input.version);
  if (error) return [error, null];
  return [null, flows.map((item) => (item.flow === input.flow ? { ...item, flowPlan } : item))];
}

function contentOf({ flow, flowPlan }: VariantFlow) {
  return flowPlan ?? builtInContent(flow);
}

/** By what the flows say: the same content saved as two versions is one way of working. */
function areSameFlows(a: ReadonlyArray<VariantFlow>, b: ReadonlyArray<VariantFlow>): boolean {
  return a.every((item) => {
    const other = b.find(({ flow }) => flow === item.flow);
    return other !== undefined && isSameContent(contentOf(item), contentOf(other));
  });
}

/** Every variant with its whole team, as it stays for the length of the evaluation. */
export function prepareVariants(
  inputs: ReadonlyArray<VariantInput>,
  {
    configOf,
    flows,
    members,
    planOf,
    saveConfig,
    snapshotOf
  }: {
    configOf(members: Array<Member>, flows: ReadonlyArray<VariantFlow>): ConfigVersion;
    flows: ReadonlyArray<VariantFlow>;
    members: ReadonlyArray<Member>;
    planOf(flow: VariantFlow["flow"], version: number): Result<FlowPlan | null>;
    saveConfig(config: ConfigVersion): string;
    snapshotOf(memberId: string, version: number): Result<Snapshot>;
  }
): Result<Array<VariantRecord>> {
  const variants: Array<VariantRecord> = [];
  for (const input of inputs) {
    const [error, team] = teamWith(members, input, snapshotOf);
    if (error) return [error, null];
    const [flowError, own] = flowsWith(flows, input, planOf);
    if (flowError) return [flowError, null];
    const isKnown = variants.some(
      (variant) => isDeepStrictEqual(variant.members, team) && areSameFlows(variant.flows ?? [], own)
    );
    if (input.kind !== VariantKind.CURRENT && isDeepStrictEqual(members, team) && areSameFlows(flows, own)) {
      return refusal(i18next.t("errors:variantUnchanged"));
    }
    if (isKnown) {
      return refusal(i18next.t("errors:variantRepeated"));
    }
    const config = configOf(team, own);
    variants.push({
      changes: configChanges(configOf([...members], flows), config),
      configVersionId: saveConfig(config),
      flows: own,
      input,
      memberName:
        "memberId" in input ? (members.find((item) => item.id === input.memberId)?.settings.name ?? "") : null,
      members: team
    });
  }
  return [null, variants];
}

/** What the variants are built on besides their settings: files that anyone may change while trials run. */
export function sourcesDigest(configs: ReadonlyArray<ConfigVersion>, maxFixRounds: number): string {
  const sources = configs.map(({ members, plugins, prompts, sdk }) => ({
    bases: members.map(({ basePrompt }) => basePrompt),
    plugins,
    prompts,
    sdk
  }));
  return createHash("sha256").update(JSON.stringify({ maxFixRounds, sources })).digest("hex").slice(0, 16);
}

/**
 * How to save the members so that the project works like the variant. Refused when someone has changed one of them
 * since the evaluation began: its result says nothing about the member as it is now.
 */
export function switchesTo(
  variant: VariantRecord,
  { frozen, team }: { frozen: ReadonlyArray<Member>; team: ReadonlyArray<Member> }
): Result<Array<MemberSwitch>> {
  const switches: Array<MemberSwitch> = [];
  for (const member of variant.members) {
    const before = frozen.find((item) => item.id === member.id);
    if (!before || isDeepStrictEqual(before, member)) continue;
    const now = team.find((item) => item.id === member.id);
    if (
      !(now && isSameInput(memberInput(now), memberInput(before)) && isDeepStrictEqual(now.settings, before.settings))
    ) {
      return refusal(i18next.t("errors:memberChangedSince", { member: before.settings.name }));
    }
    const after = { ...inputWith(now, member), enabled: member.enabled };
    switches.push({ after, before: memberInput(now), memberId: member.id });
  }
  return [null, switches];
}

/** The same for the flows, which are shared by all projects. */
export function flowSwitchesTo(
  variant: VariantRecord,
  { current, frozen }: { current: ReadonlyArray<VariantFlow>; frozen: ReadonlyArray<VariantFlow> }
): Result<Array<FlowSwitch>> {
  const switches: Array<FlowSwitch> = [];
  for (const item of variant.flows ?? []) {
    const before = frozen.find(({ flow }) => flow === item.flow);
    if (!before || isSameContent(contentOf(before), contentOf(item))) continue;
    const now = current.find(({ flow }) => flow === item.flow);
    if (!(now && isSameContent(contentOf(now), contentOf(before)))) {
      return refusal(i18next.t("errors:flowChangedSince"));
    }
    switches.push({ after: bare(contentOf(item)), before: bare(contentOf(before)), flow: item.flow });
  }
  return [null, switches];
}

function bare({ maxFixRounds, steps }: FlowContent): FlowContent {
  return { maxFixRounds, steps };
}

/** Through JSON, which is how one of the two has been saved: a key set to `undefined` is no key. */
export function isSameInput(a: MemberInput, b: MemberInput): boolean {
  return isDeepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
}
