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
