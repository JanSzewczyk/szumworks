import type { ConfigChange } from "@szumworks/shared/schemas/config-change";
import type { Choice, VariantInput } from "@szumworks/shared/schemas/evaluation";
import type { FlowContent, FlowPlan } from "@szumworks/shared/schemas/flow";
import type { Member, MemberInput } from "@szumworks/shared/schemas/team";
import type { RunFlow } from "@szumworks/shared/types/flow";

/** What only the database keeps about a case or an evaluation. */

export type CaseFeature = {
  slug: string;
  title: string;
  documents: Array<{ name: string; content: string }>;
};

/** The flows the trials of a variant go through. `null` is the built-in one. */
export type VariantFlow = { flow: RunFlow; flowPlan: FlowPlan | null };

export type VariantRecord = {
  /** Evaluations made before flows could be changed have none. */
  flows?: Array<VariantFlow>;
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

export type FlowSwitch = { flow: RunFlow; before: FlowContent; after: FlowContent };

export type ChoiceRecord = Choice & {
  flowSwitches?: Array<FlowSwitch>;
  switches: Array<MemberSwitch>;
  /** Of the whole team after the switch, which the evaluation has already tried. */
  configVersionId: string | null;
};
