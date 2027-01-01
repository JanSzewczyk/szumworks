import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { runDetails, runStep } from "../test/story-data";
import { DocumentsTab } from "./documents-tab";

const AT = "2026-03-02T10:00:00.000Z";

const SPEC = `# Feature: Greeting

**Status:** clarified

## Acceptance criteria

- [ ] AC1: Greets by name — verified by \`greet.test.js\`
- [x] AC2: Falls back to a friend
`;

function document(name: string, content: string) {
  return { content, createdAt: AT, name, stepId: null, version: 1 };
}

const meta = preview.meta({
  args: {
    details: runDetails({
      documents: [
        document("research/risks.md", "## Facts\n\n- Nothing else greets."),
        document("plan.md", "# Plan: Greeting\n\n## High-level approach\n\nOne function."),
        document("spec.md", SPEC)
      ],
      steps: [runStep({ kind: "spec-approval", status: "waiting" })]
    })
  },
  component: DocumentsTab
});

export const Specification = meta.story({});

Specification.test("Opens the document that waits for approval", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { name: "Feature: Greeting" })).toBeVisible();
  await expect(canvas.getByText(/Falls back to a friend/)).toHaveTextContent("AC2: Falls back to a friend (met)");
});

Specification.test("Opens the document the user picks", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "risks.md" }));
  await expect(canvas.getByText("Nothing else greets.")).toBeVisible();
});

export const None = meta.story({ args: { details: runDetails() } });

None.test("Says when documents appear", async ({ canvas }) => {
  await expect(canvas.getByText("No documents yet")).toBeVisible();
});
