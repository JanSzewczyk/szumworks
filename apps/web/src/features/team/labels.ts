import { BaseKind, MemberModel, MemberRole, Origin, Permission } from "@szumworks/shared";

export const ROLE_LABELS: Record<MemberRole, string> = {
  [MemberRole.DEVELOPER]: "Programista",
  [MemberRole.TESTER]: "Tester",
  [MemberRole.REVIEWER]: "Recenzent",
  [MemberRole.QA]: "QA",
  [MemberRole.RESEARCHER]: "Badacz",
  [MemberRole.ARCHITECT]: "Architekt",
  [MemberRole.SPECIALIST]: "Specjalista"
};

/** Orders of the choices on screen; object keys are kept sorted by Biome and say nothing about it. */
export const ROLE_ORDER: Array<MemberRole> = [
  MemberRole.DEVELOPER,
  MemberRole.TESTER,
  MemberRole.REVIEWER,
  MemberRole.QA,
  MemberRole.RESEARCHER,
  MemberRole.ARCHITECT,
  MemberRole.SPECIALIST
];

export const MODEL_ORDER: Array<MemberModel> = [MemberModel.SONNET, MemberModel.OPUS, MemberModel.HAIKU];

export const BASE_KIND_ORDER: Array<BaseKind> = [BaseKind.AGENT, BaseKind.SKILL, BaseKind.COMMAND, BaseKind.NONE];

export const PERMISSION_LABELS: Record<Permission, string> = {
  [Permission.READ]: "Czyta kod i dokumentację",
  [Permission.EDIT_CODE]: "Edytuje kod w swoim zakresie",
  [Permission.EDIT_TESTS]: "Pisze testy",
  [Permission.RUN_COMMANDS]: "Uruchamia polecenia",
  [Permission.RUN_APP]: "Sprawdza działającą aplikację",
  [Permission.WRITE_NOTES]: "Pisze notatki do planu",
  [Permission.ADD_CARDS]: "Dodaje karty"
};

export const BASE_KIND_LABELS: Record<BaseKind, string> = {
  [BaseKind.AGENT]: "Agent",
  [BaseKind.SKILL]: "Skill",
  [BaseKind.COMMAND]: "Polecenie",
  [BaseKind.NONE]: "Sam opis"
};

export const ORIGIN_LABELS: Record<Origin, string> = {
  [Origin.DEFAULT]: "domyślne",
  [Origin.TEMPLATE]: "z wzorca",
  [Origin.MEMBER]: "ustawione tutaj"
};

export function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  const [first = "", second = ""] = words;
  return (second ? `${first.charAt(0)}${second.charAt(0)}` : first.slice(0, 2)).toUpperCase();
}
