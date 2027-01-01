import { expect, test } from "vitest";

import { profileResolver } from "./profile-text.ts";

const resolve = profileResolver({ gateScripts: [], id: "react", name: "React", team: [] });

function check(team: string) {
  return resolve({ gate: "lint | check\n\ntest", team }, undefined, { fields: {}, shouldUseNativeValidation: false });
}

test("turns the typed text into a profile", async () => {
  const result = await check("developer | dev | my-agent");

  expect(result.values).toEqual({
    gateScripts: [["lint", "check"], ["test"]],
    id: "react",
    name: "React",
    team: [{ base: "my-agent", name: "dev", role: "developer" }]
  });
});

test("puts an incomplete team row on the team field", async () => {
  const result = await check("developer | dev");

  expect(Object.keys(result.errors)).toEqual(["team"]);
});
