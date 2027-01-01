import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import {
  type CaseDraft,
  CaseDraftSchema,
  type CaseInput,
  type ChoiceInput,
  type EvalCase,
  EvalCaseSchema,
  type Evaluation,
  type EvaluationDetails,
  EvaluationDetailsSchema,
  type EvaluationInput,
  EvaluationSchema,
  type Evaluations,
  EvaluationsSchema,
  type Trial,
  TrialSchema
} from "@szumworks/shared/schemas/evaluation";
import type { CaseSet } from "@szumworks/shared/types/evaluation";

import { type RequestOptions, request } from "~/lib/request";

/** Saving a case reads the repository, and a switch reads the catalogue of agents. */
const SLOW_MS = 120_000;

/** Where the runs of trials are read from. */
export const TRIAL_RUNS = `${ApiPath.EVALUATIONS}/runs`;

function path(...parts: Array<string>): string {
  return [ApiPath.EVALUATIONS, ...parts.map((part) => encodeURIComponent(part))].join("/");
}

function evaluation(target: string, options: RequestOptions): Promise<Result<Evaluation>> {
  return request("Evaluation", target, (body) => EvaluationSchema.parse(body), { timeoutMs: SLOW_MS, ...options });
}

function removal(target: string): Promise<Result<unknown>> {
  return request("Evaluation", target, (body) => body, { method: "DELETE", timeoutMs: SLOW_MS });
}

export function getEvaluations(): Promise<Result<Evaluations>> {
  return request("Evaluations", ApiPath.EVALUATIONS, (body) => EvaluationsSchema.parse(body));
}

export function getEvaluation(id: string): Promise<Result<EvaluationDetails>> {
  return request("Evaluation", path(id), (body) => EvaluationDetailsSchema.parse(body));
}

export function startEvaluation(input: EvaluationInput): Promise<Result<Evaluation>> {
  return evaluation(ApiPath.EVALUATIONS, { body: input, method: "POST" });
}

export function stopEvaluation(id: string): Promise<Result<Evaluation>> {
  return evaluation(path(id, "stop"), { body: {}, method: "POST" });
}

export function resumeEvaluation(id: string, budgetUsd: number): Promise<Result<Evaluation>> {
  return evaluation(path(id, "resume"), { body: { budgetUsd }, method: "POST" });
}

export function chooseVariant(id: string, input: ChoiceInput): Promise<Result<Evaluation>> {
  return evaluation(path(id, "choice"), { body: input, method: "POST" });
}

export function undoChoice(id: string): Promise<Result<Evaluation>> {
  return evaluation(path(id, "undo"), { body: {}, method: "POST" });
}

export function removeEvaluation(id: string): Promise<Result<unknown>> {
  return removal(path(id));
}

export function setVerdict(trialId: string, isAccepted: boolean | null): Promise<Result<Trial>> {
  const target = path("trials", trialId, "verdict");
  return request("Trial", target, (body) => TrialSchema.parse(body), { body: { isAccepted }, method: "PUT" });
}

export function getCaseDraft(runId: string): Promise<Result<CaseDraft>> {
  const target = path("cases", "draft", runId);
  return request("Case", target, (body) => CaseDraftSchema.parse(body), { timeoutMs: SLOW_MS });
}

export function saveCase(input: CaseInput): Promise<Result<EvalCase>> {
  const options = { body: input, method: "POST", timeoutMs: SLOW_MS } as const;
  return request("Case", path("cases"), (body) => EvalCaseSchema.parse(body), options);
}

export function setCaseSet(id: string, set: CaseSet): Promise<Result<EvalCase>> {
  const options = { body: { set }, method: "PUT" } as const;
  return request("Case", path("cases", id), (body) => EvalCaseSchema.parse(body), options);
}

export function removeCase(id: string): Promise<Result<unknown>> {
  return removal(path("cases", id));
}

export function transcriptUrl(runId: string, transcriptPath: string): string {
  return path("runs", runId, "transcripts", transcriptPath.slice(transcriptPath.lastIndexOf("/") + 1));
}
