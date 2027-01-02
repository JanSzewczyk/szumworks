import type { Project, ProjectInput } from "@szumworks/shared/schemas/project";

/**
 * What the form shows after a rescan: the fresh proposal, over what the scan cannot know. It always returns an empty
 * app start, and it only guesses the whole-repository gate, so a project's own gate stays.
 */
export function rescanInput(project: Project, scanned: ProjectInput): ProjectInput {
  const { name, lines, enabled, env, gateCommands, startCommand, startUrl } = project;
  return {
    ...scanned,
    enabled,
    env: { ...scanned.env, ...env },
    gateCommands: gateCommands.length > 0 ? gateCommands : scanned.gateCommands,
    lines,
    name,
    startCommand,
    startUrl
  };
}
