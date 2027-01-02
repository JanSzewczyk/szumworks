import type { ConfigChange } from "@szumworks/shared/config-change";
import type { Choice, VariantInput } from "@szumworks/shared/evaluation";
import type { Member, MemberInput } from "@szumworks/shared/team";

/** What only the database keeps about a case or an evaluation. */

export type CaseFeature = {
  slug: string;
  title: string;
  documents: Array<{ name: string; content: string }>;
};

export type VariantRecord = {
  input: VariantInput;
  memberName: string | null;
  changes: Array<ConfigChange>;
  /** Of the whole team of the variant. */
  configVersionId: string;
  /** The whole team as the trials of the variant get it. */
  members: Array<Member>;
};

/** A member before and after the switch, which is what taking it back needs. */
export type MemberSwitch = { memberId: string; before: MemberInput; after: MemberInput };

export type ChoiceRecord = Choice & {
  switches: Array<MemberSwitch>;
  /** Of the whole team after the switch, which the evaluation has already tried. */
  configVersionId: string | null;
};
