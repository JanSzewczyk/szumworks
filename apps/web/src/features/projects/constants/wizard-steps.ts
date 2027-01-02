export const STEPS = ["repository", "modules", "lines"] as const;

export type Step = (typeof STEPS)[number];
