import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import type { AgentCatalog, NameFinding } from "@szumworks/shared/schemas/agent-catalog";
import type { Project } from "@szumworks/shared/schemas/project";
import { LimitsSchema, type Member, MemberInputSchema, TemplateInputSchema } from "@szumworks/shared/schemas/team";
import { Hono } from "hono";

import { checkNames } from "#catalog/name-check";
import type { CatalogRepository } from "#catalog/repository";
import { fail, readBody, reply } from "#catalog/routes";
import type { TeamRepository } from "#team/repository";

export type TeamRoutesOptions = {
  repository: CatalogRepository;
  team: TeamRepository;
  catalog(): AgentCatalog;
  /** Gives the search for improvements to its new member, so that no other specialist does it instead. */
  onHunterAdded?(member: Member): void;
};

export function teamRoutes({ repository, team, catalog, onHunterAdded }: TeamRoutesOptions): Hono {
  const app = new Hono();
  const teamPath = `${ApiPath.PROJECTS}/:id/team` as const;

  app.get(ApiPath.AGENT_CATALOG, (c) => c.json(catalog()));

  app.get(ApiPath.NAME_CHECK, (c) => reply(c, nameCheck()));

  function nameCheck(): Result<Array<NameFinding>> {
    const [listError, projects] = repository.list();
    if (listError) return [listError, null];
    const current = catalog();
    const findings: Array<NameFinding> = [];
    for (const project of projects) {
      const [teamError, members] = team.team(project, current);
      if (teamError) return [teamError, null];
      findings.push(...checkNames(project, members, current));
    }
    return [null, findings];
  }

  app.get(ApiPath.MEMBER_DEFAULTS, (c) => reply(c, team.limits()));

  app.put(ApiPath.MEMBER_DEFAULTS, async (c) => {
    const [bodyError, limits] = await readBody(c, LimitsSchema);
    return bodyError ? fail(c, bodyError) : reply(c, team.saveLimits(limits));
  });

  app.get(ApiPath.TEMPLATES, (c) => reply(c, team.templates()));

  app.post(ApiPath.TEMPLATES, async (c) => {
    const [bodyError, input] = await readBody(c, TemplateInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, team.createTemplate(input));
  });

  app.put(`${ApiPath.TEMPLATES}/:id`, async (c) => {
    const [bodyError, input] = await readBody(c, TemplateInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, team.updateTemplate(c.req.param("id"), input));
  });

  app.delete(`${ApiPath.TEMPLATES}/:id`, (c) => reply(c, team.removeTemplate(c.req.param("id"))));

  app.get(teamPath, (c) => {
    const [projectError, project] = repository.find(c.req.param("id"));
    return projectError ? fail(c, projectError) : reply(c, team.team(project, catalog()));
  });

  app.post(teamPath, async (c) => {
    const [projectError, project] = repository.find(c.req.param("id"));
    if (projectError) return fail(c, projectError);
    const [bodyError, input] = await readBody(c, MemberInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, team.createMember(project, input, catalog()));
  });

  app.post(`${teamPath}/triage`, (c) => {
    const [projectError, project] = repository.find(c.req.param("id"));
    return projectError ? fail(c, projectError) : reply(c, team.addTriage(project, catalog()));
  });

  app.post(`${teamPath}/hunter`, (c) => {
    const [projectError, project] = repository.find(c.req.param("id"));
    if (projectError) return fail(c, projectError);
    const [error, member] = team.addHunter(project, catalog());
    if (error) return fail(c, error);
    onHunterAdded?.(member);
    return c.json(member);
  });

  app.post(`${teamPath}/crew`, (c) => {
    const [projectError, project] = repository.find(c.req.param("id"));
    return projectError ? fail(c, projectError) : reply(c, team.addCrew(project, catalog()));
  });

  app.post(`${teamPath}/proposal`, (c) => {
    const [projectError, project] = repository.find(c.req.param("id"));
    if (projectError) return fail(c, projectError);
    return reply(c, proposeFor(project));
  });

  function proposeFor(project: Project): Result<Array<Member>> {
    const [profilesError, profiles] = repository.profiles();
    return profilesError ? [profilesError, null] : team.propose(project, profiles, catalog());
  }

  app.put(`${ApiPath.MEMBERS}/:id`, async (c) => {
    const [memberError, projectId] = team.projectOf(c.req.param("id"));
    if (memberError) return fail(c, memberError);
    const [projectError, project] = repository.find(projectId);
    if (projectError) return fail(c, projectError);
    const [bodyError, input] = await readBody(c, MemberInputSchema);
    return bodyError ? fail(c, bodyError) : reply(c, team.updateMember(c.req.param("id"), project, input, catalog()));
  });

  app.post(`${ApiPath.MEMBERS}/:id/versions/:version/restore`, (c) => {
    const id = c.req.param("id");
    const [memberError, projectId] = team.projectOf(id);
    if (memberError) return fail(c, memberError);
    const [projectError, project] = repository.find(projectId);
    if (projectError) return fail(c, projectError);
    return reply(c, team.restoreVersion(id, Number(c.req.param("version")), project, catalog()));
  });

  app.delete(`${ApiPath.MEMBERS}/:id`, (c) => {
    const [error] = team.removeMember(c.req.param("id"));
    return error ? fail(c, error) : c.json({ removed: true });
  });

  return app;
}
