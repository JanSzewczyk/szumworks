import type { GateStep, Project } from "@szumworks/shared/schemas/project";
import { StepStatus } from "@szumworks/shared/types/project";

function step(command: string, cwd: string, module: string | null): GateStep {
  return { command, cwd, durationMs: null, exitCode: null, module, output: "", status: StepStatus.PENDING };
}

export function prepareSteps(project: Project): Array<GateStep> {
  return project.prepareCommand ? [step(project.prepareCommand, ".", null)] : [];
}

/** The gate of the whole repository, then of each module. */
export function gateSteps(project: Project): Array<GateStep> {
  return [
    ...project.gateCommands.map((command) => step(command, ".", null)),
    ...project.modules.flatMap((module) =>
      module.gateCommands.map((command) => step(command, module.path, module.path))
    )
  ];
}
