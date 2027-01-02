import { Button } from "@szum-tech/design-system";
import { MAX_FLOW_ROUNDS } from "@szumworks/shared/constants/flow";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { FlowVersion } from "@szumworks/shared/schemas/flow";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { SelectField } from "~/components/ui/select-field";

/** A select cannot hold an empty value. */
const FACTORY = "factory";

type FlowSettingsProps = {
  maxFixRounds: number | null;
  /** `undefined` while an earlier version is only looked at. */
  onRoundsChange: ((rounds: number | null) => void) | undefined;
  /** Newest first. */
  versions: ReadonlyArray<FlowVersion>;
  /** The number of the version that is shown. */
  shown: number;
  /** `undefined` while a change is being saved. */
  onShow: ((version: number) => void) | undefined;
};

/** What belongs to the whole flow and to none of its steps. */
export function FlowSettings({ maxFixRounds, onRoundsChange, versions, shown, onShow }: FlowSettingsProps) {
  const { t } = useTranslation("flows");

  function versionLabel({ createdAt, version }: FlowVersion): string {
    const context = version === versions[0]?.version ? "current" : undefined;
    return createdAt === null
      ? t("versionBuiltIn", { context, version })
      : t("versionOption", { context, date: formatDateTime(createdAt, "short"), version });
  }

  return (
    <div className="flex flex-wrap items-end gap-4">
      <div className="w-72 max-w-full">
        <SelectField
          disabled={!onRoundsChange}
          label={t("rounds")}
          onValueChange={(value) => onRoundsChange?.(value === FACTORY ? null : Number(value))}
          options={[
            { label: t("roundsFactory"), value: FACTORY },
            ...Array.from({ length: MAX_FLOW_ROUNDS + 1 }, (_, rounds) => ({
              label: String(rounds),
              value: String(rounds)
            }))
          ]}
          value={maxFixRounds === null ? FACTORY : String(maxFixRounds)}
        />
      </div>
      {versions.length > 1 ? (
        <>
          <div className="w-72 max-w-full">
            <SelectField
              disabled={!onShow}
              label={t("version")}
              onValueChange={(value) => onShow?.(Number(value))}
              options={versions.map((item) => ({ label: versionLabel(item), value: String(item.version) }))}
              value={String(shown)}
            />
          </div>
          <Button asChild className="text-primary-text px-0" variant="link">
            <Link to="/evaluations">{t("toEvaluations")}</Link>
          </Button>
        </>
      ) : null}
    </div>
  );
}
