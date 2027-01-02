import { ToggleGroup, ToggleGroupItem } from "@szum-tech/design-system";
import { useIsMobile } from "@szum-tech/design-system/hooks";
import { cn } from "@szum-tech/design-system/utils";
import type { ProjectInput } from "@szumworks/shared/schemas/project";
import { useTranslation } from "react-i18next";

import { LINE_ORDER } from "../constants/lines";
import { type LineMode, lineMode, withLineMode } from "../utils/line-mode";

const MODES: ReadonlyArray<LineMode> = ["off", "0", "1"];

/** The group's own mark of the chosen one is too faint to read a line's state at a glance. */
const ITEM = "text-muted-foreground px-3";
const CHOSEN: Record<LineMode, string> = {
  "0": "data-[state=on]:bg-primary data-[state=on]:text-primary-foreground",
  "1": "data-[state=on]:bg-primary data-[state=on]:text-primary-foreground",
  off: "data-[state=on]:bg-accent data-[state=on]:text-foreground"
};

type LineFieldsProps = {
  lines: ProjectInput["lines"];
  onChange(lines: ProjectInput["lines"]): void;
};

export function LineFields({ lines, onChange }: LineFieldsProps) {
  const { t } = useTranslation(["projects", "tasks"]);
  /** Three names side by side do not fit a phone. */
  const isMobile = useIsMobile();

  return (
    <ul className="flex flex-col">
      {LINE_ORDER.map((kind) => (
        <li
          className="border-border flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4 not-first:border-t first:pt-0"
          key={kind}
        >
          <div className="flex min-w-0 flex-1 basis-52 flex-col">
            <span className="text-body-default font-medium">{t(`tasks:lines.${kind}`)}</span>
            <span className="text-mute">{t(`lines.about.${kind}`)}</span>
          </div>
          <ToggleGroup
            aria-label={t(`tasks:lines.${kind}`)}
            className="max-md:w-full"
            onValueChange={(mode: LineMode | "") => {
              /** Clicking the chosen one would leave none chosen. */
              if (mode) onChange({ ...lines, [kind]: withLineMode(lines[kind], mode) });
            }}
            orientation={isMobile ? "vertical" : "horizontal"}
            type="single"
            value={lineMode(lines[kind])}
            variant="outline"
          >
            {MODES.map((mode) => (
              <ToggleGroupItem className={cn(ITEM, CHOSEN[mode])} key={mode} value={mode}>
                {t(`lines.modes.${mode}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </li>
      ))}
    </ul>
  );
}
