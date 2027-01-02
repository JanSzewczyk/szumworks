import { fileURLToPath } from "node:url";

import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

import { sharedConfig } from "./apps/web/vite.shared";

const web = sharedConfig();
const storybookDir = fileURLToPath(new URL("./apps/web/.storybook", import.meta.url));

export default defineConfig({
  test: {
    coverage: {
      exclude: ["**/*.{test,spec,stories}.{ts,tsx}", "**/*.d.ts", "**/env.ts"],
      /** Matched against each project's root, and the storybook one is `apps/web`. */
      include: ["{apps,packages}/*/src/**/*.{ts,tsx}", "src/**/*.{ts,tsx}"],
      provider: "v8",
      reporter: ["text", "html", "json-summary", "json"],
      reportOnFailure: true
    },
    projects: [
      {
        resolve: { tsconfigPaths: true },
        test: {
          environment: "node",
          include: ["{apps/server,packages/*}/src/**/*.{test,spec}.ts"],
          name: "server",
          setupFiles: ["apps/server/src/i18n.ts"],
          /** Engine tests run whole flows with real git; a CI runner is several times slower. */
          testTimeout: 20_000
        }
      },
      {
        resolve: { tsconfigPaths: true },
        test: {
          environment: "node",
          include: ["apps/web/src/**/*.{test,spec}.{ts,tsx}"],
          name: "web",
          setupFiles: ["apps/web/src/i18n/test-setup.ts"]
        }
      },
      /** Every story, and its `.test()` checks, in a real browser. */
      {
        /** Found only in the middle of a run on a clean computer, they reload the page under the tests. */
        optimizeDeps: {
          include: ["@hookform/resolvers/zod", "@szum-tech/design-system/hooks", "@xyflow/react", "react-hook-form"]
        },
        plugins: [...web.plugins, storybookTest({ configDir: storybookDir })],
        resolve: web.resolve,
        test: {
          browser: {
            enabled: true,
            headless: true,
            instances: [{ browser: "chromium" }],
            provider: playwright()
          },
          name: "storybook"
        }
      }
    ],
    reporters: process.env.CI ? ["dot", "github-actions"] : ["tree"]
  }
});
