import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { ApiPath } from "@szumworks/shared/constants/api";
import { type SystemStatus, SystemStatusSchema } from "@szumworks/shared/schemas/system-status";
import { afterAll, describe, expect, test } from "vitest";

import { createApp } from "#http/app";

const PORT = 4310;
const OWN_HOST = `127.0.0.1:${PORT}`;

const STATUS: SystemStatus = {
  databaseFile: "/data/szumworks.db",
  dataDir: "/data",
  lastBackupAt: null,
  migrationsApplied: 1
};

const webDir = mkdtempSync(path.join(tmpdir(), "szumworks-web-"));
writeFileSync(path.join(webDir, "index.html"), "<!doctype html><title>ui</title>");
afterAll(() => rmSync(webDir, { force: true, recursive: true }));

const app = createApp({ ports: [PORT], status: () => [null, STATUS], webDir });

function get(url: string, headers: Record<string, string> = {}) {
  return app.request(url, { headers: { host: OWN_HOST, ...headers } });
}

describe("own requests", () => {
  test("returns the system status", async () => {
    const response = await get(ApiPath.SYSTEM_STATUS, {
      origin: `http://${OWN_HOST}`,
      "sec-fetch-site": "same-origin"
    });

    expect(response.status).toBe(200);
    expect(SystemStatusSchema.parse(await response.json())).toEqual(STATUS);
  });

  test("accepts the localhost name and a request without browser headers", async () => {
    const response = await get(ApiPath.SYSTEM_STATUS, { host: `localhost:${PORT}` });

    expect(response.status).toBe(200);
  });

  test("serves the UI for a client route and forbids framing it", async () => {
    const response = await get("/projects");

    expect(response.status).toBe(200);
    expect(await response.text()).toContain("<title>ui</title>");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  });

  test("answers an unknown API path with 404, not the UI", async () => {
    const response = await get("/api/nope");

    expect(response.status).toBe(404);
  });
});

describe("foreign requests", () => {
  test.each([
    ["a foreign host (DNS rebinding)", { host: `evil.example:${PORT}` }],
    ["another local port as host", { host: "127.0.0.1:3000" }],
    ["a foreign origin", { origin: "https://evil.example" }],
    ["an opaque origin", { origin: "null" }],
    ["another localhost app", { origin: "http://localhost:3000" }],
    ["a cross-site fetch", { "sec-fetch-site": "cross-site" }],
    ["a same-site fetch from another port", { "sec-fetch-site": "same-site" }]
  ])("rejects %s", async (_name, headers) => {
    const response = await get(ApiPath.SYSTEM_STATUS, headers);

    expect(response.status).toBe(403);
  });

  test("rejects a foreign host on UI files too", async () => {
    const response = await get("/", { host: "evil.example" });

    expect(response.status).toBe(403);
  });

  test("rejects a foreign origin on a write", async () => {
    const response = await app.request("/api/anything", {
      headers: { host: OWN_HOST, origin: "https://evil.example" },
      method: "POST"
    });

    expect(response.status).toBe(403);
  });
});
