import { mkdirSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { Project } from "@szumworks/shared/schemas/project";
import i18next from "i18next";
import { type Browser, chromium, type Page } from "playwright-core";
import { z } from "zod";
import type { AgentTool } from "#adapters/agent-runner";
import type { ProcessRegistry } from "#adapters/processes";
import { runCommand } from "#catalog/command";
import type { Evidence } from "#discovery/evidence";
import { measuringTools } from "#engine/app-audit";
import { type AppProxy, startAppProxy } from "#engine/app-proxy";

/** A first build of the app can take this long. */
const START_TIMEOUT_MS = 3 * 60_000;
const LOOK_MS = 500;
const ACTION_MS = 10_000;
const MAX_PAGE_TEXT = 12_000;
const MAX_OUTPUT = 1500;
const MAX_SCREENS = 20;

const DEFAULT_URL = "http://localhost:{port}";
const VIEW = { height: 800, width: 1280 };

export type RunningApp = { url: string; tools: Array<AgentTool>; close(): Promise<void> };

export type AppOptions = {
  project: Project;
  folder: string;
  env: Record<string, string | undefined>;
  processes?: ProcessRegistry | undefined;
  wrapper: ReadonlyArray<string>;
  signal: AbortSignal;
  timeoutMs: number;
  /** Where the next picture goes, and the name the session hands it in under. */
  nextScreen(): { id: string; file: string };
  /** Set for a member who only looks: it can open and measure pages, and press nothing. */
  onEvidence?: ((evidence: Evidence) => void) | undefined;
};

/** What looking takes. The rest of the tools could change something in the app. */
const LOOKING = new Set(["open", "read", "screenshot"]);

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => resolve(typeof address === "object" && address ? address.port : 0));
    });
  });
}

/** Any answer counts: an app that shows an error page is running too. */
async function answers(url: string): Promise<boolean> {
  try {
    await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(2000) });
    return true;
  } catch {
    return false;
  }
}

/**
 * Playwright's own browser, or the user's Chrome with an empty profile. All it does goes through the proxy, addresses
 * of this computer too, which a browser would otherwise open by itself. Peer connections and name lookups would still
 * go around it, so they are switched off.
 */
async function openBrowser(proxy: AppProxy): Promise<Browser | null> {
  const options = {
    args: [
      /** The first is the name Playwright's browser knows it by, the second the one of Chrome. */
      "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
      "--webrtc-ip-handling-policy=disable_non_proxied_udp",
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"
    ],
    proxy: { bypass: "<-loopback>", server: proxy.url }
  };
  try {
    return await chromium.launch(options);
  } catch {
    return chromium.launch({ ...options, channel: "chrome" }).catch(() => null);
  }
}

async function openPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ serviceWorkers: "block", viewport: VIEW });
  const page = await context.newPage();
  page.setDefaultTimeout(ACTION_MS);
  return page;
}

/** Only the app itself can be opened, whatever a model asks for. */
function addressIn(url: string, target: string): string {
  const next = new URL(target, url);
  if (next.origin !== new URL(url).origin) throw new Error("Only the app itself can be opened.");
  return next.href;
}

function toolsOf(
  page: Page,
  url: string,
  { newPage, nextScreen, onEvidence }: Pick<AppOptions, "nextScreen" | "onEvidence"> & { newPage(): Promise<Page> }
): Array<AgentTool> {
  let taken = 0;
  async function attempt(work: () => Promise<string>): ReturnType<AgentTool["run"]> {
    try {
      return { text: await work() };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { isError: true, text: message.split("\n").slice(0, 6).join("\n") };
    }
  }
  /** A page that has left the app shows the proxy's refusal, which says nothing about the change. */
  function checkPlace(): void {
    if (new URL(page.url()).origin !== new URL(url).origin) {
      throw new Error("The page is not in the app. Open a path of the app first.");
    }
  }
  async function content(): Promise<string> {
    checkPlace();
    const { pathname, search } = new URL(page.url());
    const tree = await page.locator("body").ariaSnapshot();
    return `${pathname}${search} "${await page.title()}"\n\n${tree.slice(0, MAX_PAGE_TEXT)}`;
  }
  const target = {
    name: z.string().describe("Its visible or accessible name."),
    role: z.enum(["button", "checkbox", "combobox", "link", "menuitem", "option", "radio", "switch", "tab", "textbox"])
  };
  const tools: Array<AgentTool> = [
    {
      description: "Opens a path of the running app and returns the page as an accessibility tree.",
      input: { path: z.string().describe("Path in the app, such as `/` or `/tasks?state=done`.") },
      name: "open",
      run: (input) =>
        attempt(async () => {
          const response = await page.goto(addressIn(url, String(input.path)), { waitUntil: "load" });
          return `HTTP ${response?.status() ?? "-"} ${await content()}`;
        })
    },
    {
      description: "Returns the page as it is now, as an accessibility tree.",
      input: {},
      name: "read",
      run: () => attempt(content)
    },
    {
      description: "Clicks an element and returns the page after it.",
      input: target,
      name: "click",
      run: ({ name, role }) =>
        attempt(async () => {
          await page
            .getByRole(role as "button", { name: String(name) })
            .first()
            .click();
          await delay(LOOK_MS);
          return content();
        })
    },
    {
      description: "Types into a field, replacing what is in it.",
      input: { label: z.string().describe("Label of the field."), value: z.string() },
      name: "fill",
      run: ({ label, value }) =>
        attempt(async () => {
          await page.getByLabel(String(label)).first().fill(String(value));
          return content();
        })
    },
    {
      description: "Presses a key, such as `Enter`, `Tab` or `Escape`, and returns the page after it.",
      input: { key: z.string() },
      name: "press",
      run: ({ key }) =>
        attempt(async () => {
          await page.keyboard.press(String(key));
          await delay(LOOK_MS);
          return content();
        })
    },
    {
      description:
        "Takes a picture of the page as it is now. Its id is what a proof of the kind `screenshot` refers to.",
      input: {
        width: z.number().int().min(320).max(1920).optional().describe("Width of the window, 1280 by default.")
      },
      name: "screenshot",
      async run({ width }) {
        if (taken >= MAX_SCREENS) return { isError: true, text: "No more pictures in this session." };
        try {
          checkPlace();
          const { file, id } = nextScreen();
          await page.setViewportSize({ ...VIEW, width: typeof width === "number" ? width : VIEW.width });
          mkdirSync(path.dirname(file), { mode: 0o700, recursive: true });
          const image = await page.screenshot({ path: file });
          taken += 1;
          return { image, text: `Screenshot ${id}` };
        } catch (error) {
          return { isError: true, text: error instanceof Error ? error.message : String(error) };
        }
      }
    }
  ];
  if (!onEvidence) return tools;
  const measuring = measuringTools(page, { found: onEvidence, newPage, open: (target) => addressIn(url, target) });
  return [
    ...tools.filter(({ name }) => LOOKING.has(name)),
    ...measuring.map((tool) => ({
      ...tool,
      run: (input: Record<string, unknown>) =>
        attempt(async () => {
          if (tool.name === "audit") checkPlace();
          return (await tool.run(input)).text;
        })
    }))
  ];
}

/**
 * Starts the changed app for the QA member and looks at it with a browser of the server. The session itself has no
 * network, so its commands stay in the same sandbox as any other. Returns why not when it cannot be done.
 */
export async function startApp(options: AppOptions): Promise<RunningApp | { reason: string }> {
  const { env, folder, nextScreen, onEvidence, processes, project, signal, timeoutMs, wrapper } = options;
  if (!project.startCommand) return { reason: i18next.t("errors:noStartCommand") };
  const port = String(await freePort());
  const url = (project.startUrl || DEFAULT_URL).replaceAll("{port}", port);
  /** Whatever answers already is not the change, and may be the user's own. */
  if (await answers(url)) return { reason: i18next.t("errors:urlTaken", { url }) };

  const stopped = new AbortController();
  let isOver = false;
  const command = runCommand(project.startCommand.replaceAll("{port}", port), {
    cwd: folder,
    env: { ...env, PORT: port },
    processes,
    signal: AbortSignal.any([signal, stopped.signal]),
    timeoutMs: timeoutMs + START_TIMEOUT_MS,
    wrapper
  }).then((ended) => {
    isOver = true;
    return ended;
  });
  async function stop(): Promise<void> {
    stopped.abort();
    await command;
  }

  const until = Date.now() + START_TIMEOUT_MS;
  let isUp = false;
  while (!(isOver || isUp || signal.aborted) && Date.now() < until) {
    isUp = await answers(url);
    if (!isUp) await delay(LOOK_MS, undefined, { signal }).catch(() => undefined);
  }
  if (!isUp) {
    await stop();
    const { output } = await command;
    return { reason: i18next.t("errors:appNotStarted", { output: output.trim().slice(-MAX_OUTPUT) }) };
  }
  const proxy = await startAppProxy(url);
  const browser = await openBrowser(proxy);
  if (!browser) {
    proxy.close();
    await stop();
    return { reason: i18next.t("errors:noBrowser") };
  }
  const page = await openPage(browser);
  return {
    async close() {
      await browser.close().catch(() => undefined);
      proxy.close();
      await stop();
    },
    tools: toolsOf(page, url, { newPage: () => openPage(browser), nextScreen, onEvidence }),
    url
  };
}
