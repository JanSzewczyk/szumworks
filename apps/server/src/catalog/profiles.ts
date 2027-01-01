import type { Profile } from "@szumworks/shared/schemas/profile";
import { MemberRole } from "@szumworks/shared/types/team";
import i18next from "i18next";

const NODE_GATE = [["generate:check"], ["type-check", "typecheck"], ["biome:check", "lint"], ["test:unit", "test"]];

function team(prefix: string, label: string): Profile["team"] {
  return [
    { base: `${prefix}-developer`, name: i18next.t("profiles:developer", { label }), role: MemberRole.DEVELOPER },
    { base: `${prefix}-tester`, name: i18next.t("profiles:tester", { label }), role: MemberRole.TESTER },
    { base: `${prefix}-reviewer`, name: i18next.t("profiles:reviewer", { label }), role: MemberRole.REVIEWER }
  ];
}

export const ProfileId = {
  NEXTJS: "nextjs",
  OTHER: "other",
  PYTHON: "python",
  REACT: "react",
  TYPESCRIPT: "typescript"
} as const;

/** Built on every call, because the names follow the current language. */
export function defaultProfiles(): Array<Profile> {
  return [
    { gateScripts: NODE_GATE, id: ProfileId.NEXTJS, name: "Next.js", team: team("frontend-team:frontend", "Next.js") },
    { gateScripts: NODE_GATE, id: ProfileId.REACT, name: "React", team: team("frontend-team:frontend", "React") },
    {
      gateScripts: NODE_GATE,
      id: ProfileId.TYPESCRIPT,
      name: i18next.t("profiles:typescript"),
      team: team("frontend-team:frontend", "TypeScript")
    },
    {
      gateScripts: [["check"]],
      id: ProfileId.PYTHON,
      name: "Python",
      team: team("python-team:python", "Python")
    },
    { gateScripts: [["check"], ["lint"], ["test"]], id: ProfileId.OTHER, name: i18next.t("profiles:other"), team: [] }
  ];
}
