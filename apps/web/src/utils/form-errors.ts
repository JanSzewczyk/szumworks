import type { FieldErrors, FieldValues } from "react-hook-form";

export type Issue = { field: string; message: string };

/** The errors a resolver returns, from `modules.0.path`-style field names. Messages for one field are joined. */
export function fieldErrors<T extends FieldValues>(issues: Array<Issue>): FieldErrors<T> {
  const messages = new Map<string, Set<string>>();
  for (const { field, message } of issues) messages.set(field, (messages.get(field) ?? new Set()).add(message));

  const errors: Record<string, unknown> = {};
  for (const [field, found] of messages) {
    const path = field.split(".");
    const last = path.pop() ?? field;
    let node = errors;
    for (const key of path) {
      node[key] ??= {};
      node = node[key] as Record<string, unknown>;
    }
    node[last] = { message: [...found].join("\n"), type: "validation" };
  }
  return errors as FieldErrors<T>;
}
