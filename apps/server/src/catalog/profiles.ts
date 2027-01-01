import { MemberRole, type Profile } from "@szumworks/shared";

const NODE_GATE = [["generate:check"], ["type-check", "typecheck"], ["biome:check", "lint"], ["test:unit", "test"]];

function team(prefix: string, label: string): Profile["team"] {
  return [
    { role: MemberRole.DEVELOPER, name: `Programista ${label}`, base: `${prefix}-developer` },
    { role: MemberRole.TESTER, name: `Tester ${label}`, base: `${prefix}-tester` },
    { role: MemberRole.REVIEWER, name: `Recenzent ${label}`, base: `${prefix}-reviewer` }
  ];
}

export const ProfileId = {
  NEXTJS: "nextjs",
  REACT: "react",
  TYPESCRIPT: "typescript",
  PYTHON: "python",
  OTHER: "other"
} as const;

export const DEFAULT_PROFILES: Array<Profile> = [
  { id: ProfileId.NEXTJS, name: "Next.js", gateScripts: NODE_GATE, team: team("frontend-team:frontend", "Next.js") },
  { id: ProfileId.REACT, name: "React", gateScripts: NODE_GATE, team: team("frontend-team:frontend", "React") },
  {
    id: ProfileId.TYPESCRIPT,
    name: "TypeScript i Node",
    gateScripts: NODE_GATE,
    team: team("frontend-team:frontend", "TypeScript")
  },
  {
    id: ProfileId.PYTHON,
    name: "Python",
    gateScripts: [["check"]],
    team: team("python-team:python", "Python")
  },
  { id: ProfileId.OTHER, name: "Inne", gateScripts: [["check"], ["lint"], ["test"]], team: [] }
];
