import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { configChanges } from "@szumworks/shared/config-change";
import { type VariantInput, VariantKind } from "@szumworks/shared/evaluation";
import type { ConfigVersion } from "@szumworks/shared/run";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/service-error";
import { type Member, type MemberInput, MemberRole, type MemberSettings } from "@szumworks/shared/team";
import i18next from "i18next";
import type { MemberSwitch, VariantRecord } from "#evals/records";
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
  if (input.kind === VariantKind.CURRENT) return [null, [...members]];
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

/** Every variant with its whole team, as it stays for the length of the evaluation. */
export function prepareVariants(
  inputs: ReadonlyArray<VariantInput>,
  {
    configOf,
    members,
    saveConfig,
    snapshotOf
  }: {
    configOf(members: Array<Member>): ConfigVersion;
    members: ReadonlyArray<Member>;
    saveConfig(config: ConfigVersion): string;
    snapshotOf(memberId: string, version: number): Result<Snapshot>;
  }
): Result<Array<VariantRecord>> {
  const variants: Array<VariantRecord> = [];
  for (const input of inputs) {
    const [error, team] = teamWith(members, input, snapshotOf);
    if (error) return [error, null];
    if (variants.some((variant) => isDeepStrictEqual(variant.members, team))) {
      return refusal(i18next.t("errors:variantRepeated"));
    }
    if (input.kind !== VariantKind.CURRENT && isDeepStrictEqual(members, team)) {
      return refusal(i18next.t("errors:variantUnchanged"));
    }
    const config = configOf(team);
    variants.push({
      changes: configChanges(configOf([...members]), config),
      configVersionId: saveConfig(config),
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

/** Through JSON, which is how one of the two has been saved: a key set to `undefined` is no key. */
export function isSameInput(a: MemberInput, b: MemberInput): boolean {
  return isDeepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
}
