import { MAX_FLOW_ROUNDS } from "@szumworks/shared/constants/flow";
import { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { MemberRole } from "@szumworks/shared/types/team";
import i18next from "i18next";
import { z } from "zod";

/** What the user may change about a step. Everything else about it comes from the built-in flow. */
export const PlannedFlowStepSchema = z.strictObject({
  /** Whether a verdict can send the change back. One that cannot is only shown to the user. */
  isBlocking: z.boolean(),
  kind: z.enum(RunStepKind),
  role: z.enum(MemberRole).nullable()
});

export type PlannedFlowStep = z.infer<typeof PlannedFlowStepSchema>;

const roundsError = { error: () => i18next.t("validation:factoryRounds") };

/** A flow as the user has set it. */
export const FlowContentSchema = z.strictObject({
  /** `null` follows the limit of the whole factory. */
  maxFixRounds: z.number(roundsError).int(roundsError).min(0, roundsError).max(MAX_FLOW_ROUNDS, roundsError).nullable(),
  steps: z.array(PlannedFlowStepSchema)
});

export type FlowContent = z.infer<typeof FlowContentSchema>;

/** The version a run started with and keeps. */
export const FlowPlanSchema = FlowContentSchema.extend({ version: z.number().int() });

export type FlowPlan = z.infer<typeof FlowPlanSchema>;

export const FlowVersionSchema = z.object({
  content: FlowContentSchema,
  /** `null` for the one the app came with. */
  createdAt: z.iso.datetime().nullable(),
  version: z.number().int()
});

export type FlowVersion = z.infer<typeof FlowVersionSchema>;

/** A flow with everything it has ever been. The first version is the one in use. */
export const EditedFlowSchema = z.object({ flow: z.enum(RunFlow), versions: z.array(FlowVersionSchema).min(1) });

export type EditedFlow = z.infer<typeof EditedFlowSchema>;

/** Saving over a version someone else has made meanwhile is refused. */
export const FlowInputSchema = z.strictObject({ basedOn: z.number().int(), content: FlowContentSchema });

export type FlowInput = z.infer<typeof FlowInputSchema>;
