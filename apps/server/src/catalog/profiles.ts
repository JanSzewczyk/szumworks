import { MemberRole, type Profile } from "@szumworks/shared";

const NODE_GATE = [["generate:check"], ["type-check", "typecheck"], ["biome:check", "lint"], ["test:unit", "test"]];

function team(prefix: string, label: string): Profile["team"] {
  return [
    { base: `${prefix}-developer`, name: `Programista ${label}`, role: MemberRole.DEVELOPER },
    { base: `${prefix}-tester`, name: `Tester ${label}`, role: MemberRole.TESTER },
    { base: `${prefix}-reviewer`, name: `Recenzent ${label}`, role: MemberRole.REVIEWER }
  ];
}

export const ProfileId = {
  NEXTJS: "nextjs",
  OTHER: "other",
  PYTHON: "python",
  REACT: "react",
  TYPESCRIPT: "typescript"
} as const;

export const DEFAULT_PROFILES: Array<Profile> = [
  { gateScripts: NODE_GATE, id: ProfileId.NEXTJS, name: "Next.js", team: team("frontend-team:frontend", "Next.js") },
  { gateScripts: NODE_GATE, id: ProfileId.REACT, name: "React", team: team("frontend-team:frontend", "React") },
  {
    gateScripts: NODE_GATE,
    id: ProfileId.TYPESCRIPT,
    name: "TypeScript i Node",
    team: team("frontend-team:frontend", "TypeScript")
  },
  {
    gateScripts: [["check"]],
    id: ProfileId.PYTHON,
    name: "Python",
    team: team("python-team:python", "Python")
  },
  { gateScripts: [["check"], ["lint"], ["test"]], id: ProfileId.OTHER, name: "Inne", team: [] }
];
