/** What the activity bars add up, from the bottom of a bar. */
export const SERIES = ["commits", "tasks", "checks"] as const;

export type Series = (typeof SERIES)[number];

export const SERIES_COLORS: Record<Series, { color: string; swatch: string }> = {
  checks: { color: "var(--success)", swatch: "bg-success" },
  commits: { color: "var(--primary-text)", swatch: "bg-primary-text" },
  tasks: { color: "var(--warning)", swatch: "bg-warning" }
};
