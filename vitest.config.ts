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
          include: ["{apps,packages}/*/src/**/*.{test,spec}.{ts,tsx}"],
          name: "unit"
        }
      }
    ],
    reporters: process.env.CI ? ["dot", "github-actions"] : ["tree"]
  }
});
