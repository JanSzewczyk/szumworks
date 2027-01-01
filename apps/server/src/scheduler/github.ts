import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import i18next from "i18next";

const run = promisify(execFile);

const TIMEOUT_MS = 60_000;
const MAX_BUFFER = 10 * 1024 * 1024;

export type Gh = (args: Array<string>) => Promise<Result<string>>;

/** Reads GitHub through the user's `gh`, without a shell. Every caller only reads. */
export const gh: Gh = async (args) => {
  try {
    const { stdout } = await run("gh", args, {
      env: { ...process.env, GH_PROMPT_DISABLED: "1" },
      maxBuffer: MAX_BUFFER,
      timeout: TIMEOUT_MS
    });
    return [null, stdout];
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr?.trim();
    return [
      new ServiceError(ServiceErrorCode.UNAVAILABLE, stderr || i18next.t("errors:ghSilent"), { cause: error }),
      null
    ];
  }
};

/** `owner/name` of a GitHub remote, or `null` for any other remote. */
export function repositorySlug(remoteUrl: string | null): string | null {
  const match = /^(?:https:\/\/|ssh:\/\/git@|git@)(?:[^@/]*@)?github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(
    remoteUrl ?? ""
  );
  return match?.[1] ?? null;
}
