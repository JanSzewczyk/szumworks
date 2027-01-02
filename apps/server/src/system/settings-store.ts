import { eq } from "drizzle-orm";
import type { AppDatabase } from "#db/client";
import { settings } from "#db/schema";

/** Settings of the whole app by key. Each reader checks what it gets, because a record may be from another version. */
export function createSettingsStore({ orm }: AppDatabase) {
  return {
    read: (key: string): unknown => orm.select().from(settings).where(eq(settings.key, key)).get()?.value,

    write(key: string, value: unknown): void {
      const updatedAt = new Date();
      orm
        .insert(settings)
        .values({ key, updatedAt, value })
        .onConflictDoUpdate({ set: { updatedAt, value }, target: settings.key })
        .run();
    }
  };
}
