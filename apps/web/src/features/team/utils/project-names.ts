import type { Template } from "@szumworks/shared/schemas/team";

/** Each project once, however many of its members use the template. */
export function projectNames({ usedIn }: Pick<Template, "usedIn">): Array<string> {
  return [...new Set(usedIn.map((use) => use.projectName))];
}
