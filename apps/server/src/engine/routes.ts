import { ApiPath } from "@szumworks/shared/constants/api";
import { AnswerSchema, DecisionInputSchema, RunStartSchema } from "@szumworks/shared/schemas/run";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { fail, readBody, reply } from "#catalog/routes";
import type { Engine } from "#engine/engine";
import type { RunChange, RunRepository } from "#engine/repository";

/** Keeps the connection of a quiet run open. */
const HEARTBEAT_MS = 25_000;

/** Everything about a run that can only be looked at. The runs of trials are read from a place of their own. */
export type RunSource = Pick<Engine, "details" | "diff" | "screen" | "subscribe"> & Pick<RunRepository, "events">;

export function runReadRoutes(root: string, source: RunSource): Hono {
  const app = new Hono();

  app.get(`${root}/:id`, (c) => reply(c, source.details(c.req.param("id"))));

  app.get(`${root}/:id/diff`, async (c) => reply(c, await source.diff(c.req.param("id"))));

  app.get(`${root}/:id/evidence/:evidenceId`, (c) => {
    const [error, image] = source.screen(c.req.param("id"), Number(c.req.param("evidenceId")));
    if (error) return fail(c, error);
    return c.body(new Uint8Array(image), 200, {
      /** A picture never changes once it is taken. */
      "Cache-Control": "private, max-age=31536000, immutable",
      "Content-Type": "image/png",
      "X-Content-Type-Options": "nosniff"
    });
  });

  /**
   * `log` events carry a line of the log; the same id again replaces the line. `change` says that the run itself
   * is to be read again. A new connection gets the whole log, so a line finished in between is never missed.
   */
  app.get(`${root}/:id/events`, (c) => {
    const id = c.req.param("id");
    const [error] = source.details(id);
    if (error) return fail(c, error);
    return streamSSE(c, async (stream) => {
      const queue: Array<RunChange> = source.events(id).map((event) => ({ event, runId: id }));
      let wake: () => void = () => {};
      const unsubscribe = source.subscribe((change) => {
        if (change.runId !== id) return;
        queue.push(change);
        wake();
      });
      stream.onAbort(() => {
        unsubscribe();
        wake();
      });
      try {
        while (!stream.aborted) {
          const change = queue.shift();
          if (change?.event) {
            await stream.writeSSE({ data: JSON.stringify(change.event), event: "log", id: String(change.event.id) });
          } else if (change) {
            /** Several changes in a row ask for the same thing once. */
            while (queue[0] && !queue[0].event) queue.shift();
            await stream.writeSSE({ data: "", event: "change" });
          } else {
            const { promise, resolve } = Promise.withResolvers<void>();
            wake = resolve;
            const timer = setTimeout(resolve, HEARTBEAT_MS);
            await promise;
            clearTimeout(timer);
            if (queue.length === 0 && !stream.aborted) await stream.writeSSE({ data: "", event: "ping" });
          }
        }
      } finally {
        unsubscribe();
      }
    });
  });

  return app;
}

export function runRoutes({ engine, runs }: { engine: Engine; runs: RunRepository }): Hono {
  const app = new Hono();

  app.get(ApiPath.RUNS, (c) => reply(c, engine.list(c.req.query("projectId"))));

  app.post(ApiPath.RUNS, async (c) => {
    const [bodyError, input] = await readBody(c, RunStartSchema);
    return bodyError ? fail(c, bodyError) : reply(c, await engine.start(input.taskId));
  });

  app.route("/", runReadRoutes(ApiPath.RUNS, { ...engine, events: runs.events }));

  app.post(`${ApiPath.RUNS}/:id/stop`, async (c) => reply(c, await engine.stop(c.req.param("id"))));

  app.post(`${ApiPath.RUNS}/:id/retry`, (c) => reply(c, engine.retry(c.req.param("id"))));

  app.post(`${ApiPath.RUNS}/:id/answer`, async (c) => {
    const [bodyError, input] = await readBody(c, AnswerSchema);
    return bodyError ? fail(c, bodyError) : reply(c, engine.answer(c.req.param("id"), input));
  });

  app.post(`${ApiPath.RUNS}/:id/decision`, async (c) => {
    const [bodyError, input] = await readBody(c, DecisionInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, await engine.decide(c.req.param("id"), input));
  });

  app.post(`${ApiPath.RUNS}/:id/merge`, async (c) => reply(c, await engine.merge(c.req.param("id"))));

  return app;
}
