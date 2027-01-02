import { ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import { type ProjectInput, ProjectInputSchema, type ScanResult } from "@szumworks/shared/schemas/project";
import { expect, fn, mocked, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";
import { withQuery } from "#.storybook/with-query";

import { fakeFolders } from "../test/fake-folders";
import { projectsFolder } from "../test/folder-data";
import { project } from "../test/story-data";
import { AddProjectWizard } from "./add-project-wizard";

const INPUT = ProjectInputSchema.parse(project({ name: "form-lens", path: "/home/jan/Projects/form-lens" }));

const SCAN: ScanResult = {
  branches: ["develop", "main"],
  commit: "755a899c1",
  conflicts: [],
  input: INPUT,
  problem: null,
  ref: "origin/main",
  remoteUrl: "git@github.com:acme/form-lens.git",
  sources: [
    { field: "prepare", file: "package.json", line: 1, module: null, replaces: null, value: INPUT.prepareCommand },
    { field: "technology", file: "package.json", line: 20, module: ".", replaces: null, value: "TypeScript" },
    { field: "gate", file: "package.json", line: 8, module: ".", replaces: null, value: "npm run type-check" },
    { field: "gate", file: ".github/workflows/ci.yml", line: 24, module: ".", replaces: null, value: "npm run test" }
  ]
};

/** What comes back when the model gave no answer: the facts of git and one empty module. */
const NO_ANSWER: ScanResult = {
  ...SCAN,
  input: {
    ...INPUT,
    modules: INPUT.modules.map((module) => ({ ...module, gateCommands: [], technology: "" })),
    prepareCommand: ""
  },
  problem: "Claude is signed out. Sign in with `claude` in a terminal.",
  sources: []
};

const meta = preview.meta({
  args: {
    folder: { data: projectsFolder(), error: null },
    onAdd: fn(() => Promise.resolve()),
    onChooseFolder: fn(() => Promise.resolve()),
    onClone: fn(() => Promise.resolve(SCAN)),
    onClose: fn(),
    onScan: fn(() => Promise.resolve(SCAN))
  },
  beforeEach: fakeFolders,
  component: AddProjectWizard,
  decorators: [withQuery]
});

function added(onAdd: unknown): ProjectInput {
  return mocked(onAdd as (input: ProjectInput) => void).mock.lastCall?.[0] as ProjectInput;
}

export const Repository = meta.story({});

Repository.test("Starts in the search field", async () => {
  await waitFor(() => expect(screen.getByRole("textbox", { name: "Repository" })).toHaveFocus());
});

Repository.test("Filters the list, scans the chosen one and adds it", async ({ args, userEvent }) => {
  await expect(await screen.findByRole("button", { name: "Scan" })).toBeDisabled();
  await userEvent.type(screen.getByRole("textbox", { name: "Repository" }), "form");
  await expect(screen.getByText("2 of 3 repositories in ~/Projects")).toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: /^form-lens(?!-)/ }));
  await expect(screen.getByRole("textbox", { name: "Repository" })).toHaveValue("~/Projects/form-lens");
  await userEvent.click(screen.getByRole("button", { name: "Scan" }));

  await expect(args.onScan).toHaveBeenCalledWith(expect.objectContaining({ path: "~/Projects/form-lens" }));
  await userEvent.click(await screen.findByRole("button", { name: "Next" }));
  await userEvent.click(await screen.findByRole("button", { name: "Add and run the gate" }));

  await waitFor(() => expect(args.onAdd).toHaveBeenCalledOnce());
  await expect(added(args.onAdd)).toEqual(INPUT);
});

Repository.test("Keeps the edits on the way back and adds them", async ({ args, userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: /^blog/ }));
  await userEvent.click(screen.getByRole("button", { name: "Scan" }));
  await userEvent.click(await screen.findByRole("button", { name: "Change: Preparation" }));
  const prepare = screen.getByRole("textbox", { name: "Preparation command" });
  await userEvent.clear(prepare);
  await userEvent.type(prepare, "pnpm install");

  await userEvent.click(screen.getByRole("button", { name: "Back" }));
  await userEvent.click(screen.getByRole("button", { name: "Next" }));

  await expect(args.onScan).toHaveBeenCalledOnce();
  await userEvent.click(await screen.findByRole("button", { name: "Next" }));
  await userEvent.click(await screen.findByRole("button", { name: "Add and run the gate" }));
  await waitFor(() => expect(added(args.onAdd).prepareCommand).toBe("pnpm install"));
});

Repository.test("Opens the row that stops the next step", async ({ userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: /^blog/ }));
  await userEvent.click(screen.getByRole("button", { name: "Scan" }));
  await userEvent.click(await screen.findByRole("button", { name: "Change: App start" }));
  await userEvent.type(screen.getByRole("textbox", { name: "Address of the started app" }), "http://example.com");
  await userEvent.click(screen.getByRole("button", { name: "Done: App start" }));

  await userEvent.click(screen.getByRole("button", { name: "Next" }));

  await expect(await screen.findByRole("textbox", { name: "Address of the started app" })).toBeInTheDocument();
  await expect(screen.queryByRole("button", { name: "Add and run the gate" })).not.toBeInTheDocument();
});

Repository.test("Scans another branch and keeps the name", async ({ args, userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: /^blog/ }));
  await userEvent.click(screen.getByRole("button", { name: "Scan" }));
  const name = await screen.findByRole("textbox", { name: "Project name" });
  await userEvent.clear(name);
  await userEvent.type(name, "Forms");

  await userEvent.click(screen.getByRole("combobox", { name: "Main branch" }));
  await userEvent.click(await screen.findByRole("option", { name: "develop" }));

  await waitFor(() =>
    expect(args.onScan).toHaveBeenLastCalledWith(
      expect.objectContaining({ branch: "develop", path: "/home/jan/Projects/form-lens" })
    )
  );
  await waitFor(() => expect(screen.getByRole("textbox", { name: "Project name" })).toHaveValue("Forms"));
});

Repository.test("Shows where a value is from until it is edited", async ({ userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: /^blog/ }));
  await userEvent.click(screen.getByRole("button", { name: "Scan" }));
  await userEvent.click(await screen.findByRole("button", { name: "Change: web" }));
  const command = screen.getByRole("textbox", { name: "Command 2, web" });
  /** Of the technology and the two commands. */
  await expect(screen.getAllByRole("button", { name: "Source of the value" })).toHaveLength(3);

  await userEvent.type(command, ":unit");

  /** The icon goes at the first letter, and the field keeps the focus for the rest. */
  await expect(command).toHaveFocus();
  await expect(command).toHaveValue("npm run test:unit");
  const [technology, first, ...others] = screen.getAllByRole("button", { name: "Source of the value" });
  await expect(technology).toBeInTheDocument();
  await expect(others).toHaveLength(0);
  await userEvent.hover(first as HTMLElement);
  await expect(await screen.findByRole("tooltip")).toHaveTextContent("package.json:8");
});

Repository.test("Says when no line is on", async ({ userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: /^blog/ }));
  await userEvent.click(screen.getByRole("button", { name: "Scan" }));
  await userEvent.click(await screen.findByRole("button", { name: "Next" }));

  for (const off of await screen.findAllByRole("radio", { name: "Off" })) await userEvent.click(off);

  await expect(screen.getByText("No line is on")).toBeInTheDocument();
});

Repository.test("Scans a path typed by hand", async ({ args, userEvent }) => {
  await userEvent.type(await screen.findByRole("textbox", { name: "Repository" }), "/srv/store");
  await expect(screen.getByText("Folder on disk")).toBeInTheDocument();

  await userEvent.keyboard("{Enter}");

  await waitFor(() => expect(args.onScan).toHaveBeenCalledWith(expect.objectContaining({ path: "/srv/store" })));
});

Repository.test("Picks a repository found by browsing", async ({ userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: "Browse folders" }));
  await userEvent.click(await screen.findByRole("button", { name: /^blog/ }));

  await expect(screen.getByRole("textbox", { name: "Repository" })).toHaveValue("~/Projects/blog");
  await expect(screen.getByRole("button", { name: "Scan" })).toBeEnabled();
});

Repository.test("Clones a GitHub address into the projects folder", async ({ args, userEvent }) => {
  await userEvent.type(await screen.findByRole("textbox", { name: "Repository" }), "https://github.com/acme/store.git");
  await expect(screen.getByRole("textbox", { name: "Target folder" })).toHaveValue("~/Projects/store");

  await userEvent.click(screen.getByRole("button", { name: "Clone and scan" }));

  await waitFor(() =>
    expect(args.onClone).toHaveBeenCalledWith(
      expect.objectContaining({ targetPath: "~/Projects/store", url: "https://github.com/acme/store.git" })
    )
  );
  /** From here it is a folder, so going back does not clone again. */
  await userEvent.click(await screen.findByRole("button", { name: "Back" }));
  await expect(screen.getByRole("textbox", { name: "Repository" })).toHaveValue("~/Projects/store");
});

export const TargetTaken = meta.story({
  args: {
    onClone: fn(() =>
      Promise.reject(new ServiceError(ServiceErrorCode.ALREADY_EXISTS, "The target folder already exists"))
    )
  }
});

TargetTaken.test("Offers to scan the folder in the way", async ({ args, userEvent }) => {
  await userEvent.type(await screen.findByRole("textbox", { name: "Repository" }), "https://github.com/acme/store");
  await userEvent.click(screen.getByRole("button", { name: "Clone and scan" }));
  await expect(await screen.findByText("The target folder already exists")).toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Scan the existing folder" }));

  await waitFor(() => expect(args.onScan).toHaveBeenCalledWith(expect.objectContaining({ path: "~/Projects/store" })));
});

export const Scanning = meta.story({ args: { onScan: fn(() => new Promise<ScanResult>(() => {})) } });

Scanning.test("Shows what is being read and can be left", async ({ args, userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: /^blog/ }));
  await userEvent.click(screen.getByRole("button", { name: "Scan" }));

  await expect(await screen.findByText("Scanning blog")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await expect(args.onClose).toHaveBeenCalledOnce();
});

/** The first branch is read at once; any other one never ends. */
export const ScanningBranch = meta.story({
  args: {
    onScan: fn(({ branch }) => (branch ? new Promise<ScanResult>(() => {}) : Promise.resolve(SCAN)))
  }
});

ScanningBranch.test("Stops reading a branch when another one is chosen", async ({ args, userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: /^blog/ }));
  await userEvent.click(screen.getByRole("button", { name: "Scan" }));
  await userEvent.click(await screen.findByRole("combobox", { name: "Main branch" }));
  await userEvent.click(await screen.findByRole("option", { name: "develop" }));

  await expect(await screen.findByText("Scanning blog")).toBeInTheDocument();
  await expect(await screen.findByRole("button", { name: "Next" })).toBeDisabled();
  const first = mocked(args.onScan).mock.lastCall?.[0].signal;
  await userEvent.click(screen.getByRole("combobox", { name: "Main branch" }));
  await userEvent.click(await screen.findByRole("option", { name: "main" }));

  await waitFor(() => expect(first?.aborted).toBe(true));
  await expect(mocked(args.onScan).mock.lastCall?.[0]).toMatchObject({ branch: "main" });
  await expect(mocked(args.onScan).mock.lastCall?.[0].signal.aborted).toBe(false);
});

export const NoAnswer = meta.story({ args: { onScan: fn(() => Promise.resolve(NO_ANSWER)) } });

NoAnswer.test("Says why there is no proposal and goes on with an empty one", async ({ args, userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: /^blog/ }));
  await userEvent.click(screen.getByRole("button", { name: "Scan" }));
  await expect(await screen.findByRole("alert")).toHaveTextContent("Claude is signed out");

  await userEvent.click(screen.getByRole("button", { name: "Scan again" }));
  await waitFor(() => expect(args.onScan).toHaveBeenLastCalledWith(expect.objectContaining({ branch: "main" })));

  await userEvent.click(await screen.findByRole("button", { name: "Next" }));
  await userEvent.click(await screen.findByRole("button", { name: "Add and run the gate" }));
  await waitFor(() => expect(args.onAdd).toHaveBeenCalledOnce());
});

export const Contradictions = meta.story({
  args: {
    onScan: fn(() =>
      Promise.resolve({
        ...SCAN,
        conflicts: ["README.md says to run `npm test`, but ci.yml runs `npm run test:ci`."],
        input: { ...INPUT, env: { API_KEY: "", SKIP_ENV_VALIDATION: "true" }, gateCommands: ["npm run knip"] }
      })
    )
  }
});

Contradictions.test("Shows them, and leaves out a variable without a value", async ({ args, userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: /^blog/ }));
  await userEvent.click(screen.getByRole("button", { name: "Scan" }));
  await expect(await screen.findByRole("alert")).toHaveTextContent("README.md says to run");
  await expect(screen.getByText("1 module, 3 commands")).toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  await userEvent.click(await screen.findByRole("button", { name: "Add and run the gate" }));

  await waitFor(() => expect(added(args.onAdd).env).toEqual({ SKIP_ENV_VALIDATION: "true" }));
});

Contradictions.test("Takes the summary of a row away while its fields are open", async ({ userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: /^blog/ }));
  await userEvent.click(screen.getByRole("button", { name: "Scan" }));
  await expect(await screen.findByText("npm run knip")).toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Change: Whole repository" }));
  await expect(screen.queryByText("npm run knip")).not.toBeInTheDocument();
  await expect(screen.getByRole("textbox", { name: "Command 1, Whole repository" })).toHaveValue("npm run knip");

  await userEvent.click(screen.getByRole("button", { name: "Done: Whole repository" }));
  await expect(screen.getByText("npm run knip")).toBeInTheDocument();
});

/** Three modules, so that removing one moves the others. */
export const ManyModules = meta.story({
  args: {
    onScan: fn((): Promise<ScanResult> => {
      const [web] = INPUT.modules;
      const modules = web
        ? ["web", "api", "docs"].map((name) => ({
            ...web,
            dependsOn: name === "web" ? ["apps/api"] : [],
            name,
            path: `apps/${name}`
          }))
        : [];
      return Promise.resolve({
        ...SCAN,
        input: { ...INPUT, modules },
        sources: [
          {
            field: "depends-on",
            file: "apps/web/package.json",
            line: 14,
            module: "apps/web",
            replaces: null,
            value: "apps/api"
          }
        ]
      });
    })
  }
});

ManyModules.test("Removes the first and the last module while the others are open", async ({ args, userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: /^blog/ }));
  await userEvent.click(screen.getByRole("button", { name: "Scan" }));
  for (const name of ["web", "api", "docs"]) {
    await userEvent.click(await screen.findByRole("button", { name: `Change: ${name}` }));
  }

  await userEvent.click(screen.getByRole("button", { name: "Remove module web" }));
  await expect(screen.getByRole("textbox", { name: "Command 1, api" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Remove module docs" }));

  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  await userEvent.click(await screen.findByRole("button", { name: "Add and run the gate" }));
  await waitFor(() => expect(added(args.onAdd).modules.map((module) => module.path)).toEqual(["apps/api"]));
});

ManyModules.test("Shows where a dependency is from while it is chosen", async ({ userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: /^blog/ }));
  await userEvent.click(screen.getByRole("button", { name: "Scan" }));
  await userEvent.click(await screen.findByRole("button", { name: "Change: web" }));

  await userEvent.hover(screen.getByRole("button", { name: "Source of the value" }));
  await expect(await screen.findByRole("tooltip")).toHaveTextContent("apps/web/package.json:14");

  await userEvent.click(screen.getByRole("checkbox", { name: "api" }));
  await expect(screen.queryByRole("button", { name: "Source of the value" })).not.toBeInTheDocument();
});

export const AddFails = meta.story({
  args: { onAdd: fn(() => Promise.reject(new Error("A project with this folder is already added"))) }
});

AddFails.test("Stays and says why", async ({ args, userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: /^blog/ }));
  await userEvent.click(screen.getByRole("button", { name: "Scan" }));
  await userEvent.click(await screen.findByRole("button", { name: "Next" }));
  await userEvent.click(await screen.findByRole("button", { name: "Add and run the gate" }));

  await expect(await screen.findByText("A project with this folder is already added")).toBeInTheDocument();
  await expect(args.onClose).not.toHaveBeenCalled();
});

export const NoFolder = meta.story({
  args: { folder: { data: projectsFolder({ added: 0, folder: null, repositories: [] }), error: null } }
});

NoFolder.test("Asks for the projects folder and takes it from the browser", async ({ args, userEvent }) => {
  await expect(await screen.findByText("Point to your projects folder")).toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Choose folder" }));
  await userEvent.click(await screen.findByRole("button", { name: "Projects" }));
  await userEvent.click(await screen.findByRole("button", { name: "Choose ~/Projects" }));

  await waitFor(() => expect(args.onChooseFolder).toHaveBeenCalledWith("/home/jan/Projects"));
});

export const FolderGone = meta.story({
  args: { folder: { data: projectsFolder({ added: 0, missing: true, repositories: [] }), error: null } }
});

export const FolderLoading = meta.story({ args: { folder: { data: undefined, error: null } } });

export const FolderFailed = meta.story({
  args: { folder: { data: undefined, error: "The server did not answer" } }
});

export const Phone = Repository.extend({ globals: { viewport: { value: "mobile1" } } });
