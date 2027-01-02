import { BaseKind, MemberModel, MemberRole } from "@szumworks/shared/types/team";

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
