import type { LinesSchema } from "@szumworks/shared/schemas/project";
import type { z } from "zod";

/** What a line can be given. Level 2, merging alone, goes to one class of change in `autonomy`, never to a line. */
export const MAX_AUTONOMY_LEVEL = 1;

export const DEFAULT_LINES: z.infer<typeof LinesSchema> = {
  discovery: { enabled: false, level: 0 },
  features: { enabled: false, level: 1 },
  maintenance: { enabled: false, level: 1 }
};
