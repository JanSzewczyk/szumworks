import type { Result } from "@szumworks/shared/lib/service-error";

export type SaveResult<S> = {
  save: S;
  /** Why it was not saved, or nothing. */
  error: string | null;
};

/** Sends the changes one after another. One that is refused does not stop the others; the form shows it at its row. */
export async function saveEach<S>(
  saves: ReadonlyArray<S>,
  send: (save: S) => Promise<Result<unknown>>
): Promise<Array<SaveResult<S>>> {
  const results: Array<SaveResult<S>> = [];
  for (const save of saves) {
    const [error] = await send(save);
    results.push({ error: error?.message ?? null, save });
  }
  return results;
}
