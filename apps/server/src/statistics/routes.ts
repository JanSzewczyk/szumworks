import { ApiPath } from "@szumworks/shared/constants/api";
import {
  categorizeServiceError,
  type Result,
  ServiceError,
  ServiceErrorCode
} from "@szumworks/shared/lib/service-error";
import { OutcomeInputSchema } from "@szumworks/shared/schemas/run";
import { StatisticsFilterSchema } from "@szumworks/shared/schemas/statistics";
import { Hono } from "hono";
import { fail, readBody, reply } from "#catalog/routes";
import type { AppDatabase } from "#db/client";
import { type Facts, loadFacts } from "#statistics/facts";
import { statisticsOf } from "#statistics/measures";
import { memberStatisticsOf } from "#statistics/member";
import type { createOutcomes } from "#statistics/outcomes";

export function statisticsRoutes({
  database,
  now = () => new Date(),
  outcomes
}: {
  database: AppDatabase;
  now?(): Date;
  outcomes: Pick<ReturnType<typeof createOutcomes>, "mark">;
}): Hono {
  const app = new Hono();

  function measure<T>(work: (facts: Facts) => T): Result<T> {
    try {
      return [null, work(loadFacts(database))];
    } catch (error) {
      return [categorizeServiceError(error, "Read statistics"), null];
    }
  }

  app.get(ApiPath.STATISTICS, (c) => {
    const { data, error } = StatisticsFilterSchema.safeParse(c.req.query());
    if (error) return fail(c, new ServiceError(ServiceErrorCode.VALIDATION, error.message));
    return reply(
      c,
      measure((facts) => statisticsOf(facts, data, now()))
    );
  });

  app.get(`${ApiPath.STATISTICS}/members/:id`, (c) =>
    reply(
      c,
      measure((facts) => memberStatisticsOf(facts, c.req.param("id")))
    )
  );

  app.put(`${ApiPath.RUNS}/:id/outcome`, async (c) => {
    const [bodyError, input] = await readBody(c, OutcomeInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, outcomes.mark(c.req.param("id"), input));
  });

  return app;
}
