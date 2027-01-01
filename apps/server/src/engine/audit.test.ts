import { ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import { expect, test } from "vitest";
import { auditRepository } from "#engine/audit";
import type { Gh } from "#scheduler/github";

const GOOD = {
  "repos/acme/shop": {
    allow_merge_commit: false,
    allow_rebase_merge: true,
    allow_squash_merge: false,
    default_branch: "main",
    delete_branch_on_merge: true,
    private: false,
    security_and_analysis: {
      dependabot_security_updates: { status: "enabled" },
      secret_scanning: { status: "enabled" },
      secret_scanning_push_protection: { status: "enabled" }
    }
  },
  "repos/acme/shop/actions/permissions/workflow": {
    can_approve_pull_request_reviews: false,
    default_workflow_permissions: "read"
  },
  "repos/acme/shop/code-scanning/default-setup": { state: "configured" },
  "repos/acme/shop/private-vulnerability-reporting": { enabled: true },
  "repos/acme/shop/rules/branches/main": [
    { type: "pull_request" },
    { type: "required_status_checks" },
    { type: "non_fast_forward" }
  ],
  "repos/acme/shop/vulnerability-alerts": ""
};

function github(answers: Record<string, unknown>) {
  const asked: Array<Array<string>> = [];
  const gh: Gh = (args) => {
    asked.push(args);
    const answer = answers[args[1] ?? ""];
    const message = typeof answer === "number" ? `gh: refused (HTTP ${answer})` : "gh: Not Found (HTTP 404)";
    return Promise.resolve(
      answer === undefined || typeof answer === "number"
        ? [new ServiceError(ServiceErrorCode.UNAVAILABLE, message), null]
        : [null, JSON.stringify(answer)]
    );
  };
  return { asked, gh };
}

test("settings that are as they should be give a report without findings, and only reads are made", async () => {
  const { asked, gh } = github(GOOD);

  const [error, report] = await auditRepository(gh, "acme/shop");

  expect(error).toBeNull();
  expect(report).toMatchObject({ findings: [], notes: "Ustawienia repozytorium są w porządku." });
  expect(asked.every((args) => args.length === 2 && args[0] === "api")).toBe(true);
});

test("every setting that is off is a finding, the dangerous ones as important", async () => {
  const { gh } = github({
    "repos/acme/shop": {
      allow_merge_commit: true,
      allow_squash_merge: true,
      default_branch: "main",
      delete_branch_on_merge: false,
      private: false,
      security_and_analysis: { secret_scanning: { status: "disabled" } }
    },
    "repos/acme/shop/actions/permissions/workflow": {
      can_approve_pull_request_reviews: true,
      default_workflow_permissions: "write"
    },
    "repos/acme/shop/code-scanning/default-setup": { state: "not-configured" },
    "repos/acme/shop/private-vulnerability-reporting": { enabled: false },
    "repos/acme/shop/rules/branches/main": []
  });

  const [, report] = await auditRepository(gh, "acme/shop");

  const important = report?.findings.filter((item) => item.severity === "blocking").map((item) => item.text);
  expect(important).toHaveLength(4);
  expect(important?.[0]).toContain("main");
  expect(report?.findings).toHaveLength(9);
});

test("what cannot be read is named instead of being reported as wrong", async () => {
  const { gh } = github({
    "repos/acme/shop": { default_branch: "main", private: true },
    "repos/acme/shop/branches/main/protection": 403,
    "repos/acme/shop/rules/branches/main": 403,
    "repos/acme/shop/vulnerability-alerts": 403
  });

  const [, report] = await auditRepository(gh, "acme/shop");

  expect(report?.findings).toEqual([]);
  expect(report?.notes).toContain("reguł gałęzi głównej, alertów o zależnościach, skanowania sekretów");
});

test("a repository that cannot be read at all is an error", async () => {
  const [error] = await auditRepository(github({}).gh, "acme/shop");

  expect(error?.message).toContain("404");
});
