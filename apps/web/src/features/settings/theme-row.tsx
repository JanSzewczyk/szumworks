import { ToggleGroup, ToggleGroupItem } from "@szum-tech/design-system";
import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { FieldRow } from "~/components/field-row.tsx";
import { parseTheme, setTheme, Theme, useTheme } from "~/theme.ts";

const OPTIONS = [
  { icon: SunIcon, value: Theme.LIGHT },
  { icon: MoonIcon, value: Theme.DARK },
  { icon: MonitorIcon, value: Theme.SYSTEM }
] as const;

export function ThemeRow() {
  const { t } = useTranslation("settings");
  const theme = useTheme();
  const labelId = React.useId();

  return (
    <FieldRow description={t("theme.hint")} label={t("theme.label")} labelId={labelId}>
      <ToggleGroup
        aria-labelledby={labelId}
        onValueChange={(value) => {
          /** Pressing the chosen option again would clear it. */
          if (value) setTheme(parseTheme(value));
        }}
        type="single"
        value={theme}
        variant="outline"
      >
        {OPTIONS.map((option) => (
          <ToggleGroupItem key={option.value} value={option.value}>
            <option.icon data-icon="inline-start" />
            {t(`theme.options.${option.value}`)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </FieldRow>
  );
}
