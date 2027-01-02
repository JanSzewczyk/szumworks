import { Button } from "@szum-tech/design-system";
import type { MemberBase } from "@szumworks/shared/schemas/team";
import { BaseKind } from "@szumworks/shared/types/team";
import { useTranslation } from "react-i18next";

type AgentBaseFieldProps = {
  base: MemberBase;
  /** Names that a base which is gone most likely has now; `null` for one that is there. */
  suggestions: Array<string> | null;
  onChange(): void;
};

/** What the agent is made from, with the way to another base. */
export function AgentBaseField({ base, suggestions, onChange }: AgentBaseFieldProps) {
  const { t } = useTranslation("team");

  return (
    <div className="border-border flex items-center justify-between gap-4 rounded border px-4 py-2.5">
      <div className="flex min-w-0 flex-col">
        <span className="text-small">{t("base")}</span>
        {base.kind === BaseKind.NONE ? (
          <span className="text-body-sm">{t("baseKinds.none")}</span>
        ) : (
          <span className="font-code text-body-xs wrap-anywhere">{base.ref}</span>
        )}
        {suggestions ? (
          <span className="text-small text-error-text wrap-anywhere">
            {t("unknownName")}
            {suggestions.length > 0 ? t("maybe", { names: suggestions.join(", ") }) : ""}
          </span>
        ) : null}
      </div>
      <Button aria-label={t("changeBaseLabel")} onClick={onChange} size="sm" variant="ghost">
        {t("changeBase")}
      </Button>
    </div>
  );
}
