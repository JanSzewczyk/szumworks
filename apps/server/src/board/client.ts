import { execFile } from "node:child_process";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import i18next from "i18next";
import { z } from "zod";

const TIMEOUT_MS = 60_000;
const MAX_BUFFER = 20 * 1024 * 1024;

export type Graphql = (query: string, variables: Record<string, unknown>) => Promise<Result<unknown>>;

/** Errors that every other request would meet too. */
const AFFECTS_ALL = new Set(["RATE_LIMITED", "INSUFFICIENT_SCOPES", "FORBIDDEN"]);

const Errors = z.object({ errors: z.array(z.object({ type: z.string().optional() })).min(1) });

/** Whether GitHub answered and said no to this request in particular. */
function refusedRequest(stdout: string): boolean {
  try {
    return !Errors.parse(JSON.parse(stdout)).errors.some((error) => AFFECTS_ALL.has(error.type ?? ""));
  } catch {
    return false;
  }
}

/** The request goes through standard input: a task's text must never be read by `gh` as a flag or a file. */
export const ghGraphql: Graphql = (query, variables) =>
  new Promise((resolve) => {
    const child = execFile(
      "gh",
      ["api", "graphql", "--input", "-"],
      { env: { ...process.env, GH_PROMPT_DISABLED: "1" }, maxBuffer: MAX_BUFFER, timeout: TIMEOUT_MS },
      (error, stdout, stderr) => {
        if (error) {
          const message = stderr.trim() || i18next.t("errors:githubSilent");
          const code = refusedRequest(stdout) ? ServiceErrorCode.VALIDATION : ServiceErrorCode.UNAVAILABLE;
          resolve([new ServiceError(code, message, { cause: error }), null]);
          return;
        }
        try {
          resolve([null, (JSON.parse(stdout) as { data: unknown }).data]);
        } catch (parseError) {
          const message = i18next.t("errors:githubUnknownFormat");
          resolve([new ServiceError(ServiceErrorCode.UNAVAILABLE, message, { cause: parseError }), null]);
        }
      }
    );
    child.stdin?.on("error", () => {
      /** `gh` ended before reading the request; its exit tells why. */
    });
    child.stdin?.end(JSON.stringify({ query, variables }));
  });

export const BoardFieldsSchema = z.object({
  line: z.object({ id: z.string(), options: z.record(z.string(), z.string()) }),
  modules: z.object({ id: z.string() }),
  priority: z.object({ id: z.string(), options: z.record(z.string(), z.string()) }),
  project: z.object({ id: z.string() }),
  state: z.object({ id: z.string(), options: z.record(z.string(), z.string()) })
});

export type BoardFields = z.infer<typeof BoardFieldsSchema>;
export type BoardFieldKey = keyof BoardFields;

export type CardContent =
  | { kind: "draft"; id: string; title: string; body: string }
  | { kind: "issue"; id: string; title: string; body: string; url: string; closed: boolean };

export type RemoteItem = {
  id: string;
  archived: boolean;
  content: CardContent;
  fields: Record<BoardFieldKey, string | null>;
};

type BoardRef = { id: string; number: number; url: string };

type BoardContents = {
  isPublic: boolean;
  items: Array<RemoteItem>;
  /** Names of the columns and options the board has now. */
  options: BoardOptions;
};

export type BoardOptions = {
  /** Column and option names, in the order they are shown. */
  state: Array<string>;
  priority: Array<string>;
  line: Array<string>;
};

/** Everything Szumworks asks of the board on GitHub. */
export type BoardClient = {
  create(title: string): Promise<Result<BoardRef>>;
  /** Makes the board private and adds what it lacks; safe to run again. */
  prepare(boardId: string, options: BoardOptions): Promise<Result<BoardFields>>;
  read(boardId: string): Promise<Result<BoardContents>>;
  item(itemId: string): Promise<Result<RemoteItem | null>>;
  createDraft(boardId: string, title: string, body: string): Promise<Result<{ itemId: string; contentId: string }>>;
  setText(content: Pick<CardContent, "id" | "kind">, title: string, body: string): Promise<Result<true>>;
  /** An empty value clears the field. */
  setField(
    boardId: string,
    itemId: string,
    fields: BoardFields,
    key: BoardFieldKey,
    value: string
  ): Promise<Result<true>>;
  remove(boardId: string, itemId: string): Promise<Result<true>>;
  /** Turns a draft into an issue of the repository, which is public if the repository is. */
  convert(itemId: string, repositoryId: string): Promise<Result<{ itemId: string; contentId: string; url: string }>>;
  repositoryId(slug: string): Promise<Result<string>>;
  link(boardId: string, repositoryId: string): Promise<Result<true>>;
};
