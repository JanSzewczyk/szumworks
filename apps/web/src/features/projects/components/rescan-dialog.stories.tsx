import { type ProjectInput, ProjectInputSchema, type ScanResult } from "@szumworks/shared/schemas/project";
import { expect, fn, mocked, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";

import type { ProjectChange } from "../schemas/project-form-values";
import { project } from "../test/story-data";
import { RescanDialog } from "./rescan-dialog";

const PROJECT = project({ startCommand: "npm run dev" });
const [WEB] = PROJECT.modules as [ScanResult["input"]["modules"][number]];

function scan(gateCommands: Array<string>): ScanResult {
  return {
    branches: ["main"],
    commit: "41f78d7aa",
    conflicts: [],
    input: { ...ProjectInputSchema.parse(PROJECT), modules: [{ ...WEB, gateCommands }] },
    problem: null,
    ref: "origin/main",
    remoteUrl: null,
    sources: [
      {
        field: "gate",
        file: "package.json",
        line: 14,
        module: ".",
        replaces: "npm run test",
        value: "npm run test:unit"
      },
      { field: "gate", file: ".github/workflows/ci.yml", line: 31, module: ".", replaces: null, value: "npm run build" }
    ]
  };
}

function saved(change: unknown): ProjectInput {
  return (change as ProjectChange)(ProjectInputSchema.parse(PROJECT));
}

const meta = preview.meta({
  args: {
    error: null,
    onClose: fn(),
    onSave: fn(() => Promise.resolve()),
    project: PROJECT,
    scan: scan(["npm run type-check", "npm run test:unit", "npm run build"])
  },
  component: RescanDialog
});

export const Differences = meta.story({});

Differences.test("Saves only what stays checked", async ({ args, userEvent }) => {
  await expect(await screen.findByRole("heading", { name: "The scan found 2 differences" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("checkbox", { name: "New command" }));

  await userEvent.click(screen.getByRole("button", { name: "Accept 1 change" }));

  await waitFor(() => expect(args.onClose).toHaveBeenCalledOnce());
  const result = saved(mocked(args.onSave).mock.lastCall?.[0]);
  await expect(result.modules[0]?.gateCommands).toEqual(["npm run type-check", "npm run test:unit"]);
  await expect(result.startCommand).toBe("npm run dev");
});

Differences.test("Shows where each new value is from", async () => {
  await expect(await screen.findByText("package.json:14")).toBeInTheDocument();
  await expect(screen.getByText(".github/workflows/ci.yml:31")).toBeInTheDocument();
});

Differences.test("Cannot accept nothing", async ({ userEvent }) => {
  await userEvent.click(await screen.findByRole("checkbox", { name: "New command" }));
  await userEvent.click(screen.getByRole("checkbox", { name: "Different command" }));

  await expect(screen.getByRole("button", { name: "Accept 0 changes" })).toBeDisabled();
});

export const Missing = meta.story({ args: { scan: scan(["npm run type-check"]) } });

Missing.test("Leaves what the scan did not find unchecked", async () => {
  await expect(await screen.findByRole("checkbox", { name: "Command the scan did not find" })).not.toBeChecked();
});

export const Same = meta.story({ args: { scan: scan(WEB.gateCommands) } });

Same.test("Says there is nothing to accept", async () => {
  await expect(await screen.findByRole("heading", { name: "The scan found no differences" })).toBeInTheDocument();
  await expect(screen.queryByRole("button", { name: /Accept/ })).not.toBeInTheDocument();
});

export const Scanning = meta.story({ args: { scan: undefined } });

export const ScanFailed = meta.story({ args: { error: "There is no branch main", scan: undefined } });

ScanFailed.test("Shows why the repository could not be read", async () => {
  await expect(await screen.findByRole("alert")).toHaveTextContent("There is no branch main");
});

export const NoAnswer = meta.story({
  args: {
    scan: {
      ...scan([]),
      input: {
        ...scan([]).input,
        modules: [{ ...WEB, gateCommands: [], technology: "" }],
        prepareCommand: "",
        startCommand: ""
      },
      problem: "Claude is signed out"
    }
  }
});

NoAnswer.test("Proposes nothing when the model gave no answer", async () => {
  await expect(await screen.findByRole("alert")).toHaveTextContent("Claude is signed out");
  await expect(screen.getByRole("heading", { name: "The scan failed" })).toBeInTheDocument();
  await expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
});

export const Conflicts = meta.story({
  args: {
    scan: {
      ...scan(WEB.gateCommands),
      conflicts: ["README.md says to run `npm test`, but ci.yml runs `npm run test:ci`."]
    }
  }
});

export const Refused = meta.story({ args: { onSave: fn(() => Promise.reject(new Error("The database is locked"))) } });

Refused.test("Stays open and says why saving failed", async ({ args, userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: "Accept 2 changes" }));

  await expect(await screen.findByRole("alert")).toHaveTextContent("The database is locked");
  await expect(args.onClose).not.toHaveBeenCalled();
});
