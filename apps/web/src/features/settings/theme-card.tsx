import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ToggleGroup,
  ToggleGroupItem
} from "@szum-tech/design-system";
import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";

import { ui } from "~/i18n/index.ts";
import { parseTheme, setTheme, Theme, useTheme } from "~/theme.ts";

const OPTIONS = [
  { icon: SunIcon, value: Theme.LIGHT },
  { icon: MoonIcon, value: Theme.DARK },
  { icon: MonitorIcon, value: Theme.SYSTEM }
] as const;

export function ThemeCard() {
  const text = ui().settings.theme;
  const theme = useTheme();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
        <CardDescription>{text.hint}</CardDescription>
      </CardHeader>
      <CardContent>
        <ToggleGroup
          aria-label={text.title}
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
              {text.options[option.value]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </CardContent>
    </Card>
  );
}
