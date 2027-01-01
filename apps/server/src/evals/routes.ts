import { ApiPath } from "@szumworks/shared/constants/api";
import {
  CaseInputSchema,
  CaseSetInputSchema,
  ChoiceInputSchema,
  EvaluationInputSchema,
  ResumeInputSchema,
  VerdictInputSchema
} from "@szumworks/shared/schemas/evaluation";
import { Hono } from "hono";
import { fail, readBody, reply } from "#catalog/routes";
import { runReadRoutes } from "#engine/routes";
import type { EvaluationService } from "#evals/evaluations";

export function evaluationRoutes({ evaluations }: { evaluations: EvaluationService }): Hono {
  const app = new Hono();
  const root = ApiPath.EVALUATIONS;
  const casesPath = `${root}/cases` as const;
  const runsPath = `${root}/runs` as const;

  app.get(root, (c) => reply(c, evaluations.list()));

  app.post(root, async (c) => {
    const [bodyError, input] = await readBody(c, EvaluationInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, evaluations.start(input));
  });

  app.get(`${casesPath}/draft/:runId`, async (c) => reply(c, await evaluations.draft(c.req.param("runId"))));

  app.post(casesPath, async (c) => {
    const [bodyError, input] = await readBody(c, CaseInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, await evaluations.saveCase(input));
  });

  app.put(`${casesPath}/:id`, async (c) => {
    const [bodyError, input] = await readBody(c, CaseSetInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, evaluations.setCaseSet(c.req.param("id"), input.set));
  });

  app.delete(`${casesPath}/:id`, async (c) => reply(c, await evaluations.removeCase(c.req.param("id"))));

  /** Runs of trials can be looked at like any other, and nothing can be done with them. */
  app.route(
    "/",
    runReadRoutes(runsPath, {
      details: evaluations.runDetails,
      diff: evaluations.runDiff,
      events: evaluations.runs.events,
      screen: evaluations.screen,
      subscribe: evaluations.subscribe
    })
  );

  app.get(`${runsPath}/:id/transcripts/:file`, (c) => {
    const [error, text] = evaluations.transcript(c.req.param("id"), c.req.param("file"));
    return error ? fail(c, error) : c.text(text, 200, { "X-Content-Type-Options": "nosniff" });
  });

  app.put(`${root}/trials/:id/verdict`, async (c) => {
    const [bodyError, input] = await readBody(c, VerdictInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, evaluations.verdict(c.req.param("id"), input.isAccepted));
  });

  app.get(`${root}/:id`, (c) => reply(c, evaluations.details(c.req.param("id"))));

  app.delete(`${root}/:id`, async (c) => reply(c, await evaluations.remove(c.req.param("id"))));

  app.post(`${root}/:id/stop`, async (c) => reply(c, await evaluations.stop(c.req.param("id"))));

  app.post(`${root}/:id/resume`, async (c) => {
    const [bodyError, input] = await readBody(c, ResumeInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, evaluations.resume(c.req.param("id"), input.budgetUsd));
  });

  app.post(`${root}/:id/choice`, async (c) => {
    const [bodyError, input] = await readBody(c, ChoiceInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, evaluations.choose(c.req.param("id"), input));
  });

  app.post(`${root}/:id/undo`, (c) => reply(c, evaluations.undo(c.req.param("id"))));

  return app;
}
