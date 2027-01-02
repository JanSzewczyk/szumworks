import { ProjectInputSchema } from "@szumworks/shared/schemas/project";
import { expect, mocked, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";
import { withQuery } from "#.storybook/with-query";

import { fakeFolders } from "../test/fake-folders";
import { project } from "../test/story-data";
import { PointFolderButton } from "./point-folder-button";

const PROJECT = project({ folderState: "missing", path: "/home/jan/gone" });

const meta = preview.meta({
  args: { project: PROJECT },
  beforeEach() {
    fakeFolders();
    const folders = mocked(window.fetch).getMockImplementation() ?? window.fetch;
    mocked(window.fetch).mockImplementation((input, init) =>
      String(input).includes(`/api/projects/${PROJECT.id}`)
        ? Promise.resolve(Response.json(init?.method === "PUT" ? PROJECT : { latestRun: null, project: PROJECT }))
        : folders(input, init)
    );
  },
  component: PointFolderButton,
  decorators: [withQuery]
});

export const Missing = meta.story({});

Missing.test("Saves only the new folder and gives the focus back", async ({ canvas, userEvent }) => {
  const button = canvas.getByRole("button", { name: "Point to folder" });
  await userEvent.click(button);
  await userEvent.click(await screen.findByRole("button", { name: /^blog/ }));
  await userEvent.click(screen.getByRole("button", { name: "Choose ~/Projects/blog" }));

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  await expect(button).toHaveFocus();
  const body = mocked(window.fetch).mock.calls.find(([, init]) => init?.method === "PUT")?.[1]?.body;
  await expect(JSON.parse(String(body))).toEqual({
    ...ProjectInputSchema.parse(PROJECT),
    path: "/home/jan/Projects/blog"
  });
});
