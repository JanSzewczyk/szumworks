import { builtInContent, type FlowContent, isSameContent, type RunFlow } from "@szumworks/shared/flow";
import type { ConfigVersion } from "@szumworks/shared/run";
import { z } from "zod";

export const ConfigPart = {
  BASE: "base",
  DESCRIPTION: "description",
  /** Steps, roles or rounds the user has changed. `name` is the flow. */
  FLOW: "flow",
  JOINED: "joined",
  LEFT: "left",
  LIMITS: "limits",
  MODEL: "model",
  PERMISSIONS: "permissions",
  /** A plugin with the agents and skills in it. */
  PLUGIN: "plugin",
  /** The instructions the engine writes itself. */
  PROMPTS: "prompts",
  /** The version of Claude Code the sessions run in. */
  SDK: "sdk"
} as const;

export type ConfigPart = (typeof ConfigPart)[keyof typeof ConfigPart];

export const ConfigChangeSchema = z.object({
  from: z.string(),
  /** The member, the plugin or the flow it is about; empty for the rest. */
  name: z.string(),
  part: z.enum(ConfigPart),
  to: z.string()
});

export type ConfigChange = z.infer<typeof ConfigChangeSchema>;

type ConfigMember = ConfigVersion["members"][number];

function memberChanges(before: ConfigMember, after: ConfigMember): Array<ConfigChange> {
  const { name } = after;
  function isSame(key: "limits" | "permissions"): boolean {
    return JSON.stringify(before[key]) === JSON.stringify(after[key]);
  }
  return [
    ...(before.model === after.model ? [] : [{ from: before.model, name, part: ConfigPart.MODEL, to: after.model }]),
    ...(before.description === after.description ? [] : [{ from: "", name, part: ConfigPart.DESCRIPTION, to: "" }]),
    ...(before.basePrompt === after.basePrompt ? [] : [{ from: "", name, part: ConfigPart.BASE, to: "" }]),
    ...(isSame("limits") ? [] : [{ from: "", name, part: ConfigPart.LIMITS, to: "" }]),
    ...(isSame("permissions") ? [] : [{ from: "", name, part: ConfigPart.PERMISSIONS, to: "" }])
  ];
}

type ConfigFlow = NonNullable<ConfigVersion["flows"]>[number];

/** A flow that is not listed is as the app came with it. */
function flowChanges(before: ReadonlyArray<ConfigFlow>, after: ReadonlyArray<ConfigFlow>): Array<ConfigChange> {
  const names = [...new Set([...before, ...after].map(({ flow }) => flow))];
  function contentOf(flows: ReadonlyArray<ConfigFlow>, name: RunFlow): FlowContent {
    return flows.find(({ flow }) => flow === name) ?? builtInContent(name);
  }
  return names
    .filter((name) => !isSameContent(contentOf(before, name), contentOf(after, name)))
    .map((name) => ({ from: "", name, part: ConfigPart.FLOW, to: "" }));
}

/** What is different between two configurations. Renaming a member changes nothing in its work. */
export function configChanges(before: ConfigVersion, after: ConfigVersion): Array<ConfigChange> {
  const old = new Map(before.members.map((member) => [member.memberId, member]));
  const ids = new Set(after.members.map((member) => member.memberId));
  const plugins = new Map(before.plugins.map((plugin) => [plugin.name, plugin]));
  const kept = new Set(after.plugins.map((plugin) => plugin.name));
  return [
    ...after.members.flatMap((member) => {
      const known = old.get(member.memberId);
      return known ? memberChanges(known, member) : [{ from: "", name: member.name, part: ConfigPart.JOINED, to: "" }];
    }),
    ...before.members
      .filter((member) => !ids.has(member.memberId))
      .map((member) => ({ from: "", name: member.name, part: ConfigPart.LEFT, to: "" })),
    ...after.plugins
      .filter((plugin) => plugins.get(plugin.name)?.digest !== plugin.digest)
      .map(({ name, version }) => ({
        from: plugins.get(name)?.version ?? "",
        name,
        part: ConfigPart.PLUGIN,
        to: version
      })),
    ...before.plugins
      .filter((plugin) => !kept.has(plugin.name))
      .map(({ name, version }) => ({ from: version, name, part: ConfigPart.PLUGIN, to: "" })),
    ...flowChanges(before.flows ?? [], after.flows ?? []),
    ...(before.prompts === after.prompts ? [] : [{ from: "", name: "", part: ConfigPart.PROMPTS, to: "" }]),
    ...(before.sdk === after.sdk ? [] : [{ from: before.sdk, name: "", part: ConfigPart.SDK, to: after.sdk }])
  ];
}
