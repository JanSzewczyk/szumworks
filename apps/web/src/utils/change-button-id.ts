/** The button that opens the dialog of a project, where focus goes back to. */
export function changeButtonId(projectId: string): string {
  return `built-in-project-${projectId}`;
}
