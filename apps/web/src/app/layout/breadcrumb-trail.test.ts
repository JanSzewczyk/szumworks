import { expect, test } from "vitest";

import { breadcrumbTrail } from "./breadcrumb-trail";

const FLOWS = { label: "Przepływy", link: { to: "/flows" } };
const TEAM = { label: "Zespół", link: { to: "/team" } };
const PROJECTS = { label: "Projekty", link: { to: "/projects" } };
const PROJECT = { label: "Craft", link: { params: { projectId: "p1" }, to: "/projects/$projectId" } };
const PROJECT_TEAM = { label: "Zespół", link: { params: { projectId: "p1" }, to: "/projects/$projectId/team" } };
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
  ["/projects/new", [PROJECTS, { label: "Dodaj projekt" }]],
  ["/projects/$projectId", [PROJECTS, { label: "Craft" }]],
  ["/projects/$projectId/", [PROJECTS, { label: "Craft" }]],
  ["/projects/$projectId/config", [PROJECTS, { label: "Craft" }]],
  ["/projects/$projectId/gate", [PROJECTS, { label: "Craft" }]],
  ["/projects/$projectId/schedule", [PROJECTS, { label: "Craft" }]],
  ["/runs/$runId", [{ label: "Przebiegi", link: { to: "/runs" } }, { label: "Filtry" }]],
  ["/projects/$projectId/team", [PROJECTS, PROJECT, { label: "Zespół" }]],
  ["/projects/$projectId/team/new", [PROJECTS, PROJECT, PROJECT_TEAM, { label: "Nowy członek zespołu" }]],
  ["/projects/$projectId/team/$memberId", [PROJECTS, PROJECT, PROJECT_TEAM, { label: "Tester" }]],
  ["/team/foreman", [TEAM, { label: "Brygadzista" }]],
  ["/team/guard", [TEAM, { label: "Strażnik projektu" }]],
  ["/team/catalog", [TEAM, { label: "Katalog agentów i skilli" }]],
  ["/team/$agentId", [TEAM, { label: "Recenzent" }]],
  ["/team/templates/$templateId", [TEAM, { label: "Recenzent" }]]
])("the trail of %s", (path, trail) => {
  expect(breadcrumbTrail(path, { flowId: "task", projectId: "p1", templateId: "t1" }, NAMES)).toEqual(trail);
});

test("an agent that does not exist yet has a name of its own", () => {
  const trail = breadcrumbTrail("/team/templates/$templateId", { templateId: "new" }, {});

  expect(trail).toEqual([TEAM, { label: "Nowy agent" }]);
});

test("a flow that does not exist leaves only the way back to the list", () => {
  expect(breadcrumbTrail("/flows/$flowId", { flowId: "nope" }, {})).toEqual([FLOWS]);
});

test("names that are not loaded are left out, and the links above them stay", () => {
  const trail = breadcrumbTrail("/projects/$projectId/team/$memberId", { projectId: "p1" }, {});

  expect(trail).toEqual([PROJECTS, PROJECT_TEAM]);
});

test("an address without a page has no trail", () => {
  expect(breadcrumbTrail("/nope", {}, NAMES)).toEqual([]);
});
