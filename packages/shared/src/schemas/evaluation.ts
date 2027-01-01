import { EVALUATED_FLOWS, MAX_TRIALS, MAX_VARIANTS } from "@szumworks/shared/constants/evaluation";
import { ConfigChangeSchema } from "@szumworks/shared/schemas/config-change";
import { GateStepSchema } from "@szumworks/shared/schemas/project";
import { FailureSchema, RunTaskSchema } from "@szumworks/shared/schemas/run";
import { MemberBaseSchema } from "@szumworks/shared/schemas/team";
import {
  CaseSet,
  CaseState,
  ChoiceKind,
  EvaluationStatus,
  StopReason,
  TrialOutcome,
  VariantKind
} from "@szumworks/shared/types/evaluation";
import { RunFlow } from "@szumworks/shared/types/flow";
import { MemberModel } from "@szumworks/shared/types/team";
import i18next from "i18next";
import { z } from "zod";

export const EvalCaseSchema = z.object({
  baseCommit: z.string(),
  /** Criteria the hidden tests prove, as places in the task's list, from 1. A model judges the others. */
  covered: z.array(z.number().int()),
  createdAt: z.iso.datetime(),
  flow: z.enum(RunFlow),
  id: z.string(),
  /** The change was approved and merged, so the case has a known good answer. */
  isSolved: z.boolean(),
  projectId: z.string(),
  projectName: z.string(),
  /** What the original run cost, which is what a trial is expected to. */
  runCostUsd: z.number(),
  runId: z.string(),
  set: z.enum(CaseSet),
  state: z.enum(CaseState),
  /** Output of the command that made the case broken. */
  stateDetail: z.string(),
  task: RunTaskSchema,
  tests: z.array(z.string())
});

export type EvalCase = z.infer<typeof EvalCaseSchema>;

/** What a run would be saved as. */
export const CaseDraftSchema = z.object({
  /** The case the run already is, if it is one. */
  caseId: z.string().nullable(),
  /** The task as the run got it, with the answers the user gave on the way. */
  description: z.string(),
  isSolved: z.boolean(),
  /** Why it cannot be a case, or `null`. */
  refusal: z.string().nullable(),
  tests: z.array(z.string())
});

export type CaseDraft = z.infer<typeof CaseDraftSchema>;

export const CaseInputSchema = z.strictObject({
  description: z.string().trim(),
  runId: z.string().min(1),
  set: z.enum(CaseSet),
  tests: z.array(z.string().min(1))
});

export type CaseInput = z.infer<typeof CaseInputSchema>;

/** Hard cases become regression ones when the team has learned to do them. */
export const CaseSetInputSchema = z.strictObject({ set: z.enum(CaseSet) });

/** One way of doing the work: the team as it is, or with one thing changed. */
export const VariantInputSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal(VariantKind.CURRENT) }),
  z.strictObject({ kind: z.literal(VariantKind.NO_TESTER) }),
  z.strictObject({
    flow: z.enum(EVALUATED_FLOWS),
    kind: z.literal(VariantKind.FLOW),
    version: z.number().int().min(0)
  }),
  z.strictObject({
    /** Only what differs from the member as it is. */
    base: MemberBaseSchema.optional(),
    description: z.string().trim().optional(),
    kind: z.literal(VariantKind.MEMBER),
    memberId: z.string().min(1, { error: () => i18next.t("validation:chooseMember") }),
    model: z.enum(MemberModel).optional()
  }),
  z.strictObject({
    kind: z.literal(VariantKind.VERSION),
    memberId: z.string().min(1, { error: () => i18next.t("validation:chooseMember") }),
    version: z.number().int().positive()
  })
]);

export type VariantInput = z.infer<typeof VariantInputSchema>;

const trialsError = { error: () => i18next.t("validation:trialCount", { max: MAX_TRIALS }) };

const budgetError = { error: () => i18next.t("validation:evaluationBudget") };

const variantsError = { error: () => i18next.t("validation:variantCount", { max: MAX_VARIANTS }) };

const BudgetSchema = z.number(budgetError).positive(budgetError).max(1000, budgetError);

export const EvaluationInputSchema = z.strictObject({
  budgetUsd: BudgetSchema,
  caseIds: z.array(z.string().min(1)).min(1, { error: () => i18next.t("validation:chooseCase") }),
  judgeModel: z.enum(MemberModel),
  projectId: z.string().min(1, { error: () => i18next.t("validation:chooseProject") }),
  set: z.enum(CaseSet),
  /** How many times each variant does each case. */
  trials: z.number(trialsError).int(trialsError).min(1, trialsError).max(MAX_TRIALS, trialsError),
  /** Besides the team as it is, which every evaluation begins with: a result means something only beside another. */
  variants: z.array(VariantInputSchema).max(MAX_VARIANTS - 1, variantsError)
});

export type EvaluationInput = z.infer<typeof EvaluationInputSchema>;

export const ResumeInputSchema = z.strictObject({ budgetUsd: BudgetSchema });

/** What the judge is told to return. The descriptions reach the model. */
export const JudgementResultSchema = z.object({
  criteria: z
    .array(
      z.object({
        criterion: z.number().int().describe("The number in front of the criterion."),
        evidence: z.string().describe("The file and the code that show it, or what is missing."),
        met: z.boolean()
      })
    )
    .describe("One entry for every criterion you were given.")
});

export const JudgementSchema = JudgementResultSchema.extend({
  /** Relative to the folder of transcripts. */
  transcriptPath: z.string()
});

export type Judgement = z.infer<typeof JudgementSchema>;

export const TrialSchema = z.object({
  caseId: z.string(),
  costUsd: z.number(),
  durationMs: z.number(),
  /** Whether the project's own checks were green at the end. */
  gate: z.boolean().nullable(),
  id: z.string(),
  judgement: JudgementSchema.nullable(),
  number: z.number().int(),
  outcome: z.enum(TrialOutcome).nullable(),
  reason: FailureSchema.nullable(),
  rounds: z.number().int(),
  runId: z.string().nullable(),
  startedAt: z.iso.datetime().nullable(),
  /** The checks once more with the hidden tests put in. */
  tests: z.array(GateStepSchema).nullable(),
  title: z.string(),
  /** Whether the user would accept the change. */
  userVerdict: z.boolean().nullable(),
  variant: z.number().int()
});

export type Trial = z.infer<typeof TrialSchema>;

const MeanSchema = z.number().nullable();

/** One variant in numbers. Trials that do not count are in none of them except the cost. */
export const VariantResultSchema = z.object({
  costUsd: MeanSchema,
  /** Trials that count. */
  counted: z.number().int(),
  durationMs: MeanSchema,
  passed: z.number().int(),
  rounds: MeanSchema
});

export type VariantResult = z.infer<typeof VariantResultSchema>;

export const VariantSchema = z.object({
  /** What is different from the team as it was at the start. Empty for the current one. */
  changes: z.array(ConfigChangeSchema),
  input: VariantInputSchema,
  memberName: z.string().nullable(),
  result: VariantResultSchema
});

export type Variant = z.infer<typeof VariantSchema>;

export const ChoiceSchema = z.object({
  at: z.iso.datetime(),
  kind: z.enum(ChoiceKind),
  note: z.string(),
  undoneAt: z.iso.datetime().nullable(),
  variant: z.number().int()
});

export type Choice = z.infer<typeof ChoiceSchema>;

/** The variant to work with from now on. The current one is a choice too: the change was rejected. */
export const ChoiceInputSchema = z.strictObject({
  note: z.string().trim(),
  variant: z.number().int().min(0)
});

export type ChoiceInput = z.infer<typeof ChoiceInputSchema>;

/** How often two judgements of the same trials agree. */
export const AgreementSchema = z.object({ agreed: z.number().int(), trials: z.number().int() });

export const EvaluationSchema = z.object({
  /** The judge against the user, over trials both have looked at. */
  agreement: AgreementSchema,
  budgetUsd: z.number(),
  choice: ChoiceSchema.nullable(),
  createdAt: z.iso.datetime(),
  /** Trials that have ended. */
  done: z.number().int(),
  finishedAt: z.iso.datetime().nullable(),
  id: z.string(),
  judgeModel: z.enum(MemberModel),
  projectId: z.string(),
  projectName: z.string(),
  set: z.enum(CaseSet),
  spentUsd: z.number(),
  status: z.enum(EvaluationStatus),
  stopDetail: z.string(),
  stopReason: z.enum(StopReason).nullable(),
  total: z.number().int(),
  trials: z.number().int(),
  variants: z.array(VariantSchema)
});

export type Evaluation = z.infer<typeof EvaluationSchema>;

export const EvaluationDetailsSchema = EvaluationSchema.extend({ results: z.array(TrialSchema) });

export type EvaluationDetails = z.infer<typeof EvaluationDetailsSchema>;

/** A project whose team is not the one its regression set was last run with. */
export const ProposalSchema = z.object({
  cases: z.number().int(),
  /** Empty when the set has never been run. */
  changes: z.array(ConfigChangeSchema),
  costUsd: z.number(),
  projectId: z.string(),
  projectName: z.string()
});

export type Proposal = z.infer<typeof ProposalSchema>;

export const EvaluationsSchema = z.object({
  cases: z.array(EvalCaseSchema),
  evaluations: z.array(EvaluationSchema),
  proposals: z.array(ProposalSchema)
});

export type Evaluations = z.infer<typeof EvaluationsSchema>;

/** Trials made to check what the user thinks of the change themselves. `null` takes it back. */
export const VerdictInputSchema = z.strictObject({ isAccepted: z.boolean().nullable() });
