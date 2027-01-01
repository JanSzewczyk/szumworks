import { mkdirSync } from "node:fs";
import path from "node:path";
import { shareableEnv } from "@szumworks/shared/utils/task-prompt";
import { commandEnv } from "#catalog/command";
import { claudeEnv } from "#system/claude-cli";

/** A run executes code an agent wrote, so nothing that looks like a credential of the user comes along. */
const CREDENTIAL = /key|token|secret|passw|pwd_|auth|credential|cookie|askpass/i;

type Environment = Record<string, string | undefined>;

/** Git and `gh` as if the user had never signed in: no helper, no keys, no account. */
function signedOut(emptyDir: string): Environment {
  return {
    GH_CONFIG_DIR: emptyDir,
    GIT_ASKPASS: "/usr/bin/false",
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_KEY_0: "credential.helper",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_VALUE_0: "",
    GIT_SSH_COMMAND: "/usr/bin/false",
    GIT_TERMINAL_PROMPT: "0"
  };
}

function withoutCredentials(base: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(claudeEnv(base)).filter(([name]) => !CREDENTIAL.test(name)));
}

/** An empty folder that stands in for the configuration of `gh`. */
export function emptyConfigDir(dataDir: string): string {
  const folder = path.join(dataDir, "no-access");
  mkdirSync(folder, { mode: 0o700, recursive: true });
  return folder;
}

/** For the commands of the gate: with the project's own variables, which the user wrote for them. */
export function gateEnv(base: NodeJS.ProcessEnv, project: Record<string, string>, emptyDir: string): Environment {
  return { ...commandEnv(withoutCredentials(base), project), ...signedOut(emptyDir) };
}

/** For a session: a model can print its variables, so it gets only the harmless ones of the project. */
export function agentEnv(base: NodeJS.ProcessEnv, project: Record<string, string>, emptyDir: string): Environment {
  return { ...gateEnv(base, shareableEnv(project), emptyDir), ENABLE_CLAUDEAI_MCP_SERVERS: "false" };
}
