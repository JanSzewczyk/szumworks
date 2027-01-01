import { setTimeout as delay } from "node:timers/promises";
import { EvidenceSource } from "@szumworks/shared/types/improvement";
import axe from "axe-core";
import i18next from "i18next";
import type { Page } from "playwright-core";
import { z } from "zod";
import type { AgentTool } from "#adapters/agent-runner";
import type { Evidence } from "#discovery/evidence";

/** WCAG 2.2 on the levels A and AA. */
const RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const LOADS = 3;
const SETTLE_MS = 800;

/** What Google calls a good page. Anything worse is evidence. */
const LIMITS = { layoutShift: 0.1, paintMs: 2500 };

const ViolationsSchema = z.array(z.object({ count: z.number().int(), id: z.string(), targets: z.array(z.string()) }));

const LoadSchema = z.object({ bytes: z.number(), layoutShift: z.number(), loadMs: z.number(), paintMs: z.number() });

type Load = z.infer<typeof LoadSchema>;

/** Runs in the page before its own scripts. */
const WATCH = `window.__watched = { layoutShift: 0, paintMs: 0 };
new PerformanceObserver((list) => { for (const entry of list.getEntries()) window.__watched.paintMs = entry.startTime; })
  .observe({ buffered: true, type: "largest-contentful-paint" });
new PerformanceObserver((list) => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__watched.layoutShift += entry.value; })
  .observe({ buffered: true, type: "layout-shift" });`;

const READ = `(() => {
  const [page] = performance.getEntriesByType("navigation");
  const all = [page, ...performance.getEntriesByType("resource")];
  return { ...window.__watched, bytes: all.reduce((sum, entry) => sum + (entry?.transferSize ?? 0), 0), loadMs: page?.loadEventEnd ?? 0 };
})()`;

function middle(loads: ReadonlyArray<Load>, name: keyof Load): number {
  return loads.map((load) => load[name]).sort((a, b) => a - b)[Math.floor(loads.length / 2)] ?? 0;
}

/** The place comes from a model and ends up on a card. */
function placeOf(page: Page): string {
  return new URL(page.url()).pathname.slice(0, 120);
}

/**
 * Measurements of the running app. Their results are the server's own, so they can be evidence. The name of one has no
 * path in it: the same problem on another page is not a new one.
 */
export function measuringTools(
  page: Page,
  { found, newPage, open }: { found(evidence: Evidence): void; newPage(): Promise<Page>; open(path: string): string }
): Array<AgentTool> {
  function record(id: string, text: string): string {
    found({ id, level: 1, since: null, source: EvidenceSource.APP, text, url: null });
    return `${text} [evidence: ${id}]`;
  }

  async function audit(): Promise<string> {
    await page.evaluate(axe.source);
    const options = JSON.stringify({ resultTypes: ["violations"], runOnly: RULES });
    const answer = await page.evaluate(
      `axe.run(document, ${options}).then(({ violations }) => violations.map(({ id, nodes }) => ({ count: nodes.length, id, targets: nodes.slice(0, 3).map((node) => String(node.target).slice(0, 200)) })))`
    );
    /** The page could answer for the audit, so only rules known here are taken from it. */
    const known = new Map(axe.getRules(RULES).map((rule) => [rule.ruleId, rule.help]));
    const lines = ViolationsSchema.parse(answer).flatMap(({ count, id, targets }) => {
      const help = known.get(id);
      if (help === undefined) return [];
      const text = i18next.t("routine:proposal.broken", { page: placeOf(page), places: count, rule: help });
      return [`${record(`app:${id}`, text)}\n  ${targets.join("\n  ")}`];
    });
    return lines.length > 0 ? lines.join("\n") : "No accessibility problem that a program can find.";
  }

  async function measure(target: string): Promise<string> {
    const loads: Array<Load> = [];
    for (let index = 0; index < LOADS; index += 1) {
      const fresh = await newPage();
      try {
        await fresh.addInitScript(WATCH);
        await fresh.goto(open(target), { waitUntil: "load" });
        await delay(SETTLE_MS);
        loads.push(LoadSchema.parse(await fresh.evaluate(READ)));
      } finally {
        await fresh.context().close();
      }
    }
    const paint = Math.round(middle(loads, "paintMs"));
    const shift = Math.round(middle(loads, "layoutShift") * 1000) / 1000;
    const place = new URL(open(target)).pathname.slice(0, 120);
    const slow = `LCP ${paint} ms: ${place}`;
    const jumps = `CLS ${shift}: ${place}`;
    return [
      `Middle of ${LOADS} loads with an empty cache on this computer. Only what is over a limit is evidence.`,
      paint > LIMITS.paintMs ? record("app:slow-paint", slow) : slow,
      shift > LIMITS.layoutShift ? record("app:layout-shift", jumps) : jumps,
      `Load ${Math.round(middle(loads, "loadMs"))} ms, ${Math.round(middle(loads, "bytes") / 1024)} KB`
    ].join("\n");
  }

  return [
    {
      description: "Checks the page that is open against WCAG 2.2 AA and returns the problems with their evidence.",
      input: {},
      name: "audit",
      run: async () => ({ text: await audit() })
    },
    {
      description: "Loads a path of the app several times and returns how fast it appears and how much it moves.",
      input: { path: z.string().describe("Path in the app, such as `/`.") },
      name: "measure",
      run: async (input) => ({ text: await measure(String(input.path)) })
    }
  ];
}
