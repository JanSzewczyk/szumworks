import { expect, test } from "vitest";

import { breadcrumbTrail } from "./breadcrumb-trail";

const FLOWS = { label: "Przepływy", link: { to: "/flows" } };
const TEAM = { label: "Zespół", link: { to: "/team" } };
const PROJECT = { label: "Craft", link: { params: { projectId: "p1" }, to: "/team/$projectId" } };
const NAMES = { member: "Tester", project: "Craft", run: "Filtry", template: "Recenzent" };

test.each([
  ["/dashboard", [{ label: "Pulpit" }]],
  ["/flows", [{ label: "Przepływy" }]],
  ["/flows/$flowId", [FLOWS, { label: "Zadanie" }]],
  [
    "/flows/$flowId/edit",
    [FLOWS, { label: "Zadanie", link: { params: { flowId: "task" }, to: "/flows/$flowId" } }, { label: "Edycja" }]
  ],
  ["/settings", [{ label: "Ustawienia" }]],
  ["/projects/new", [{ label: "Projekty", link: { to: "/projects" } }, { label: "Dodaj projekt" }]],
  ["/projects/$projectId", [{ label: "Projekty", link: { to: "/projects" } }, { label: "Craft" }]],
  ["/projects/$projectId/", [{ label: "Projekty", link: { to: "/projects" } }, { label: "Craft" }]],
  ["/projects/$projectId/config", [{ label: "Projekty", link: { to: "/projects" } }, { label: "Craft" }]],
  ["/projects/$projectId/gate", [{ label: "Projekty", link: { to: "/projects" } }, { label: "Craft" }]],
  ["/projects/$projectId/schedule", [{ label: "Projekty", link: { to: "/projects" } }, { label: "Craft" }]],
  ["/runs/$runId", [{ label: "Przebiegi", link: { to: "/runs" } }, { label: "Filtry" }]],
  ["/team/$projectId", [TEAM, { label: "Craft" }]],
  ["/team/$projectId/new", [TEAM, PROJECT, { label: "Nowy członek zespołu" }]],
  ["/team/$projectId/$memberId", [TEAM, PROJECT, { label: "Tester" }]],
  ["/team/catalog", [TEAM, { label: "Katalog agentów i skilli" }]],
  ["/team/templates/$templateId", [TEAM, { label: "Recenzent" }]]
])("the trail of %s", (path, trail) => {
  expect(breadcrumbTrail(path, { flowId: "task", projectId: "p1", templateId: "t1" }, NAMES)).toEqual(trail);
});

test("a template that does not exist yet has a name of its own", () => {
  const trail = breadcrumbTrail("/team/templates/$templateId", { templateId: "new" }, {});

  expect(trail).toEqual([TEAM, { label: "Nowy wzorzec" }]);
});

test("a flow that does not exist leaves only the way back to the list", () => {
  expect(breadcrumbTrail("/flows/$flowId", { flowId: "nope" }, {})).toEqual([FLOWS]);
});

test("names that are not loaded are left out, and the links above them stay", () => {
  const trail = breadcrumbTrail("/team/$projectId/$memberId", { projectId: "p1" }, {});

  expect(trail).toEqual([TEAM]);
});

test("an address without a page has no trail", () => {
  expect(breadcrumbTrail("/nope", {}, NAMES)).toEqual([]);
});
