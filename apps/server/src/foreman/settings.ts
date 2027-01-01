import { getLogger } from "@logtape/logtape";
import { DEFAULT_FACTORY_LIMITS } from "@szumworks/shared/constants/factory";
import { categorizeServiceError, type Result } from "@szumworks/shared/lib/service-error";
import { type FactoryLimits, FactoryLimitsSchema, FactorySwitchSchema } from "@szumworks/shared/schemas/factory";
import type { AppDatabase } from "#db/client";
import { createSettingsStore } from "#system/settings-store";

const log = getLogger(["app", "foreman"]);

const SWITCH_KEY = "factory";
const LIMITS_KEY = "factory-limits";

export type FactorySettings = ReturnType<typeof createFactorySettings>;

/** The factory's switch and limits. Without a record, and with one that cannot be read, the factory is off. */
export function createFactorySettings(database: AppDatabase) {
  const { read, write } = createSettingsStore(database);

  function isEnabled(): boolean {
    return FactorySwitchSchema.safeParse(read(SWITCH_KEY)).data?.enabled ?? false;
  }

  return {
    isEnabled,

    limits(): FactoryLimits {
      const value = read(LIMITS_KEY);
      if (value === undefined) return DEFAULT_FACTORY_LIMITS;
      const parsed = FactoryLimitsSchema.safeParse(value);
      if (parsed.success) return parsed.data;
      log.error("Read factory limits failed, using the defaults", { error: parsed.error });
      return DEFAULT_FACTORY_LIMITS;
    },

    saveLimits(limits: FactoryLimits): Result<FactoryLimits> {
      try {
        write(LIMITS_KEY, limits);
        return [null, limits];
      } catch (error) {
        return [categorizeServiceError(error, "Save factory limits"), null];
      }
    },

    switchTo(enabled: boolean): Result<boolean> {
      try {
        write(SWITCH_KEY, { enabled });
        log.info("Factory switched", { enabled });
        return [null, enabled];
      } catch (error) {
        return [categorizeServiceError(error, "Switch factory"), null];
      }
    }
  };
}
