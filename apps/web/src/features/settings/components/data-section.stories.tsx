import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { APP_VERSION } from "~/lib/version";
import { DataSection } from "./data-section";

const meta = preview.meta({
  args: {
    status: {
      databaseFile: "/Users/me/.szumworks/szumworks.db",
      dataDir: "/Users/me/.szumworks",
      lastBackupAt: "2027-01-02T08:00:00.000Z",
      migrationsApplied: 12
    }
  },
  component: DataSection
});

export const WithBackup = meta.story({});

WithBackup.test("Shows the version of the app", async ({ canvas }) => {
  await expect(canvas.getByText("App version").nextElementSibling).toHaveTextContent(APP_VERSION);
});

export const NoBackupYet = meta.story({
  args: {
    status: {
      databaseFile: "/Users/me/.szumworks/szumworks.db",
      dataDir: "/Users/me/.szumworks",
      lastBackupAt: null,
      migrationsApplied: 1
    }
  }
});

NoBackupYet.test("Says that there is no backup", async ({ canvas }) => {
  await expect(canvas.getByText("Last backup").nextElementSibling).toHaveTextContent("none");
});
