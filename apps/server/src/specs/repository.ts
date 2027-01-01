import type { RunDocument } from "@szumworks/shared/schemas/run";
import { and, desc, eq } from "drizzle-orm";
import type { AppDatabase } from "#db/client";
import { documents, features, tasks } from "#db/schema";

export type FeatureRow = typeof features.$inferSelect;

export type SpecRepository = ReturnType<typeof createSpecRepository>;

/**
 * The documents of features. They live here while a feature is prepared, so its checkout and the user's own stay
 * untouched, and reach the repository with the pull requests of its slices. Reads and writes throw.
 */
export function createSpecRepository({ orm }: AppDatabase, now: () => Date = () => new Date()) {
  function find(taskId: string): FeatureRow | null {
    return orm.select().from(features).where(eq(features.taskId, taskId)).get() ?? null;
  }

  function latest(taskId: string): Array<RunDocument> {
    const rows = orm
      .select()
      .from(documents)
      .where(eq(documents.taskId, taskId))
      .orderBy(desc(documents.version))
      .all();
    return rows
      .filter((row, index) => rows.findIndex((other) => other.name === row.name) === index)
      .map(({ content, createdAt, name, stepId, version }) => ({
        content,
        createdAt: createdAt.toISOString(),
        name,
        stepId,
        version
      }));
  }

  function read(taskId: string, name: string): string | null {
    return latest(taskId).find((document) => document.name === name)?.content ?? null;
  }

  return {
    approve(taskId: string, document: "plan" | "spec", isApproved: boolean): void {
      const at = isApproved ? now() : null;
      orm
        .update(features)
        .set(document === "plan" ? { planApprovedAt: at } : { planApprovedAt: null, specApprovedAt: at })
        .where(eq(features.taskId, taskId))
        .run();
    },

    /** Gives the feature its folder, which it keeps however its title changes. */
    create(taskId: string, slug: string): FeatureRow {
      orm.insert(features).values({ slug, taskId }).onConflictDoNothing().run();
      return find(taskId) as FeatureRow;
    },

    find,

    /** Whether another feature of the project has taken the folder. */
    isTaken(projectId: string, slug: string): boolean {
      return (
        orm
          .select({ id: features.taskId })
          .from(features)
          .innerJoin(tasks, eq(tasks.id, features.taskId))
          .where(and(eq(tasks.projectId, projectId), eq(features.slug, slug)))
          .get() !== undefined
      );
    },

    latest,

    read,

    /** The same text is the same version. */
    save(
      taskId: string,
      { content, name, runId, stepId }: { name: string; content: string; runId: string; stepId: string }
    ) {
      const before = latest(taskId).find((document) => document.name === name);
      if (before?.content === content) return;
      orm
        .insert(documents)
        .values({ content, createdAt: now(), name, runId, stepId, taskId, version: (before?.version ?? 0) + 1 })
        .run();
    }
  };
}
