import type { GateStep } from "@szumworks/shared/schemas/project";

export function gateStep(values: Partial<GateStep> = {}): GateStep {
  return {
    command: "npm test",
    cwd: ".",
    durationMs: 4200,
    exitCode: 0,
    module: null,
    output: "",
    status: "passed",
    ...values
  };
}
