export const CatalogKind = {
  AGENT: "agent",
  SKILL: "skill"
} as const;

export type CatalogKind = (typeof CatalogKind)[keyof typeof CatalogKind];

export const CatalogSource = {
  PLUGIN: "plugin",
  PROJECT: "project",
  USER: "user"
} as const;

export type CatalogSource = (typeof CatalogSource)[keyof typeof CatalogSource];

export const NameKind = {
  AGENT: "agent",
  PLUGIN: "plugin",
  SKILL: "skill"
} as const;
