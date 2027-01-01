import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      exclude: ["**/*.{test,spec}.{ts,tsx}", "**/*.d.ts", "**/env.ts"],
      include: ["{apps,packages}/*/src/**/*.{ts,tsx}"],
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
          setupFiles: ["apps/server/src/i18n.ts"]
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
      }
    ],
    reporters: process.env.CI ? ["dot", "github-actions"] : ["tree"]
  }
});
