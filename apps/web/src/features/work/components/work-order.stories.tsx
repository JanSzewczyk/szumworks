import { Toaster } from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import type { WorkItem } from "@szumworks/shared/schemas/work";
import { expect, screen, spyOn, waitFor } from "storybook/test";
import preview from "#.storybook/preview";
import { withQuery } from "#.storybook/with-query";
import { withRouter } from "#.storybook/with-router";

import { queryClient } from "~/lib/query-client";
import { workItem } from "~/test/work-story-data";
import { useWorkOrder } from "../mutations/use-work-order";
import { useWork } from "../queries/use-work";
import { loadWork } from "../test/loaded-work";
import { WorkTab } from "./work-tab";

const NOW = new Date(2027, 0, 2, 21, 30);

function task(title: string, values: Partial<WorkItem> = {}): WorkItem {
  return workItem({ taskId: title.toLowerCase(), title, ...values });
}

const WORK = [
  workItem({ key: "run:sent-back", runId: "sent-back", runStatus: "waiting-slot", title: "Sent back" }),
  task("First"),
  task("Second"),
  task("Third"),
  task("Fourth"),
  task("Shortcuts", { isPinned: true, reason: "line-off", state: "on-hold" })
];

/** The table with its real saving, as the page puts them together. */
function Queue() {
  return (
    <WorkTab
      isFactoryOn
      now={NOW}
      onQueue={() => undefined}
      order={useWorkOrder(useWork())}
      projects={[{ id: "store", name: "store" } as Project]}
      queueing={null}
      runs={[]}
      tasks={[]}
    />
  );
}

const meta = preview.meta({
  beforeEach() {
    queryClient.clear();
    loadWork(WORK);
  },
  component: Queue,
  decorators: [
    withRouter,
    withQuery,
    (Story) => (
      <div className="flex flex-col gap-6">
        <Story />
        <Toaster />
      </div>
    )
  ]
});

/** The requests to save, each of which waits for its answer. */
function saves() {
  const requests: Array<{ keys: Array<string>; answer(body: unknown, status?: number): void }> = [];
  spyOn(globalThis, "fetch").mockImplementation(
    (_, init) =>
      new Promise((resolve) => {
        requests.push({
          answer: (body, status = 200) => resolve(Response.json(body, { status })),
          keys: (JSON.parse(String(init?.body)) as { keys: Array<string> }).keys
        });
      })
  );
  return requests;
}

/** The titles from the top, a fixed one with a star. */
function shown(): string {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => {
      const title = row.querySelector("a")?.textContent ?? "";
      return row.querySelector('[aria-label^="Unpin"]') ? `${title}*` : title;
    })
    .join(", ");
}

/** What the screen reader has just been told. */
async function said(text: string) {
  await waitFor(() => expect(screen.getByText(text)).toBeInTheDocument());
}

type Keyboard = { keyboard(keys: string): Promise<void> };

async function grab(userEvent: Keyboard, title: string, position: number) {
  screen.getByRole("button", { name: `Move: ${title}, store` }).focus();
  await userEvent.keyboard("{Enter}");
  await said(`Grabbed ${title}, store, position ${position} of 4.`);
}

async function moveTo(userEvent: Keyboard, key: string, title: string, position: number) {
  await userEvent.keyboard(key);
  await said(`${title}, store, position ${position} of 4.`);
}

async function drop(userEvent: Keyboard, title: string, position: number) {
  await userEvent.keyboard("{Enter}");
  await said(`Dropped ${title}, store at position ${position} of 4.`);
}

export const Queued = meta.story({});

Queued.test("A dropped row fixes everything above it, at once", async ({ userEvent }) => {
  const requests = saves();
  await grab(userEvent, "Third", 3);
  await moveTo(userEvent, "{ArrowUp}", "Third", 2);
  await drop(userEvent, "Third", 2);

  await expect(shown()).toBe("Sent back, First*, Third*, Second, Fourth, Shortcuts");
  await expect(requests.map(({ keys }) => keys)).toEqual([["task:first", "task:third", "task:shortcuts"]]);
});

Queued.test("The last change stays when two are saved in a row", async ({ canvas, userEvent }) => {
  const requests = saves();
  await grab(userEvent, "Second", 2);
  await moveTo(userEvent, "{ArrowUp}", "Second", 1);
  await drop(userEvent, "Second", 1);
  await userEvent.click(canvas.getByRole("button", { name: "Restore order" }));

  requests[0]?.answer(WORK.toReversed());
  await waitFor(() => expect(requests).toHaveLength(2));
  await expect(requests[1]?.keys).toEqual([]);
  await expect(shown()).toBe("Sent back, Second, First, Third, Fourth, Shortcuts");

  requests[1]?.answer(WORK);
  await waitFor(() => expect(shown()).toBe("Sent back, First, Second, Third, Fourth, Shortcuts"));
});

Queued.test("A refused change puts the row back and says why", async ({ userEvent }) => {
  const requests = saves();
  await grab(userEvent, "First", 1);
  await moveTo(userEvent, "{ArrowDown}", "First", 2);
  await drop(userEvent, "First", 2);
  await expect(shown()).toBe("Sent back, Second*, First*, Third, Fourth, Shortcuts");

  requests[0]?.answer({ message: "The disk is full." }, 500);
  await expect(await screen.findByText("The disk is full.")).toBeInTheDocument();
  await expect(shown()).toBe("Sent back, First, Second, Third, Fourth, Shortcuts");
});

Queued.test("A refresh waits for the end of the drag and of the saving", async ({ userEvent }) => {
  const requests = saves();
  const started = WORK.filter(({ title }) => title !== "Third");
  await grab(userEvent, "Third", 3);
  loadWork(started);
  await moveTo(userEvent, "{ArrowUp}", "Third", 2);
  await expect(shown()).toBe("Sent back, First, Second, Third, Fourth, Shortcuts");

  await drop(userEvent, "Third", 2);
  loadWork(started);
  await expect(shown()).toBe("Sent back, First*, Third*, Second, Fourth, Shortcuts");

  requests[0]?.answer(started);
  await waitFor(() => expect(shown()).toBe("Sent back, First, Second, Fourth, Shortcuts"));
});

Queued.test("A drag given up saves nothing and lets the refresh in", async ({ userEvent }) => {
  const requests = saves();
  await grab(userEvent, "Third", 3);
  await moveTo(userEvent, "{ArrowUp}", "Third", 2);
  loadWork(WORK.slice(1));
  await userEvent.keyboard("{Escape}");
  await said("Cancelled. Third, store is back at position 3 of 4.");

  await expect(shown()).toBe("First, Second, Third, Fourth, Shortcuts");
  await expect(requests).toEqual([]);
});
