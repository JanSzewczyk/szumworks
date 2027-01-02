import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import { ROUTINE_KINDS } from "@szumworks/shared/constants/routine";
import type { Member } from "@szumworks/shared/schemas/team";
import { expect, fn, mocked, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import type { ForemanSave } from "../schemas/foreman-project-values";
import { project, routine } from "../test/story-data";
import { ForemanProjectDialog } from "./foreman-project-dialog";

/** Only what the dialog reads of a member. */
function member(id: string, name: string, role: Member["settings"]["role"], enabled = true): Member {
  return { enabled, id, settings: { name, role } } as Member;
}

const LINES = { ...DEFAULT_LINES, maintenance: { enabled: true, level: 1 } };
const DEVELOPER = member("dev", "Developer", "developer");
const HUNTER = member("hunter", "Improvement hunter", "specialist");

const meta = preview.meta({
  args: {
    addingHunter: false,
    members: [DEVELOPER, member("test", "Tester", "tester")],
    onAddHunter: fn(),
    onClose: fn(),
    onClosed: fn(),
    onSave: fn(async (saves: Array<ForemanSave>) => saves.map((save) => ({ error: null, save }))),
    project: project({ lines: LINES }),
    routines: ROUTINE_KINDS.map((kind) =>
      routine({ enabled: kind === "dependencies", intervalDays: 7, kind, memberId: null })
    )
  },
  component: ForemanProjectDialog,
  decorators: [withRouter]
});

export const Open = meta.story({
  play: async () => {
    /** It fades in. */
    await waitFor(() => expect(screen.getByRole("dialog", { name: "store" })).toBeVisible());
  }
});

Open.test("Keeps the choices of what is off closed", async () => {
  await expect(screen.getByRole("combobox", { name: "Frequency: Dependency updates" })).toBeEnabled();
  await expect(screen.getByRole("combobox", { name: "Frequency: Tool patches" })).toBeDisabled();
  await expect(screen.getByRole("combobox", { name: "Who: Tool patches" })).toBeDisabled();
  await expect(screen.getByRole("combobox", { name: "Who: Repository settings" })).toHaveTextContent("No agent");
});

Open.test("Sends only what changed, then closes", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("switch", { name: "New features" }));
  await userEvent.click(screen.getByRole("combobox", { name: "Frequency: Dependency updates" }));
  await userEvent.click(await screen.findByRole("option", { name: "Monthly" }));
  /** The page is hidden from assistive technology until the list has closed. */
  await userEvent.click(await screen.findByRole("combobox", { name: "Who: Dependency updates" }));
  const names = (await screen.findAllByRole("option")).map((option) => option.textContent);
  await expect(names).toEqual(["By role", "Developer"]);
  await userEvent.click(screen.getByRole("option", { name: "Developer" }));
  await userEvent.click(await screen.findByRole("button", { name: "Save changes" }));

  await waitFor(() => expect(args.onClose).toHaveBeenCalledOnce());
  await expect(args.onSave).toHaveBeenCalledExactlyOnceWith([
    { key: "lines", lines: { features: !LINES.features.enabled } },
    { key: "dependencies", settings: { enabled: true, intervalDays: 30, memberId: "dev" } }
  ]);
});

Open.test("Sends nothing when nothing changed", async ({ args, userEvent }) => {
  const tools = screen.getByRole("switch", { name: "Tool patches" });
  await userEvent.click(tools);
  await userEvent.click(tools);
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

  await waitFor(() => expect(args.onClose).toHaveBeenCalledOnce());
  await expect(args.onSave).not.toHaveBeenCalled();
});

Open.test("Adds the hunter that looking for improvements needs", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("button", { name: "Add an improvement hunter" }));
  await expect(args.onAddHunter).toHaveBeenCalledOnce();
  await expect(args.onSave).not.toHaveBeenCalled();
});

export const WithHunter = meta.story({ args: { members: [DEVELOPER, HUNTER] } });

WithHunter.test("Offers the hunter in place of the button", async () => {
  await expect(screen.getByRole("combobox", { name: "Who: Looking for improvements" })).toBeInTheDocument();
  await expect(screen.queryByRole("button", { name: "Add an improvement hunter" })).not.toBeInTheDocument();
});

export const PartlyRefused = meta.story({
  args: {
    onSave: fn(async (saves: Array<ForemanSave>) =>
      saves.map((save) => ({ error: save.key === "dev-tools" ? "Nobody in the team can do this" : null, save }))
    )
  }
});

PartlyRefused.test("Stays open and sends only the refused row again", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("switch", { name: "New features" }));
  await userEvent.click(screen.getByRole("switch", { name: "Tool patches" }));
  await userEvent.click(screen.getByRole("switch", { name: "Issue triage" }));
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

  await expect(await screen.findByRole("alert")).toHaveTextContent("Nobody in the team can do this");
  const refused = screen.getByRole("switch", { name: "Tool patches" });
  await expect(refused).toHaveAccessibleDescription("Nobody in the team can do this");
  await waitFor(() => expect(refused).toHaveFocus());
  await expect(args.onClose).not.toHaveBeenCalled();
  await expect(mocked(args.onSave).mock.lastCall?.[0]).toHaveLength(3);

  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(args.onSave).toHaveBeenCalledTimes(2));
  await expect(mocked(args.onSave).mock.lastCall?.[0].map(({ key }) => key)).toEqual(["dev-tools"]);
});

export const LinesRefused = meta.story({
  args: {
    onSave: fn(async (saves: Array<ForemanSave>) => saves.map((save) => ({ error: "No such project", save })))
  }
});

LinesRefused.test("Shows the error at the lines", async ({ userEvent }) => {
  await userEvent.click(screen.getByRole("switch", { name: "Discovery" }));
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

  await expect(await screen.findByRole("alert")).toHaveTextContent("No such project");
  await expect(screen.getByRole("switch", { name: "Discovery" })).toHaveAccessibleDescription("No such project");
});

export const MemberGone = meta.story({
  args: {
    members: [member("dev", "Developer", "developer", false)],
    routines: [routine({ enabled: false, kind: "dependencies", memberId: "dev" })]
  }
});

MemberGone.test("Lets the user replace who cannot do it, also in what is off", async ({ userEvent }) => {
  const who = screen.getByRole("combobox", { name: "Who: Dependency updates" });
  await expect(who).toHaveTextContent("Developer (cannot do this)");
  await userEvent.click(who);
  await userEvent.click(await screen.findByRole("option", { name: "By role" }));
  await expect(screen.queryByRole("combobox", { name: "Who: Dependency updates" })).not.toBeInTheDocument();
});
