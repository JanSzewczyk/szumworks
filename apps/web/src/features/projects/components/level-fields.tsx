import { Badge, ToggleGroup, ToggleGroupItem } from "@szum-tech/design-system";
import { useIsMobile } from "@szum-tech/design-system/hooks";
import type { ProjectInput } from "@szumworks/shared/schemas/project";
import { useTranslation } from "react-i18next";

import { LINE_ORDER } from "../constants/lines";
import { type LineLevel, lineLevel } from "../utils/line-mode";

const LEVELS: ReadonlyArray<LineLevel> = ["0", "1"];

/** The group's own mark of the chosen one is too faint to read a line's level at a glance. */
const ITEM = "text-muted-foreground px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground";

type LevelFieldsProps = {
  lines: ProjectInput["lines"];
  onChange(lines: ProjectInput["lines"]): void;
};

/** How far each line goes. Whether it is on is only shown: the foreman's page switches it. */
export function LevelFields({ lines, onChange }: LevelFieldsProps) {
  const { t } = useTranslation(["projects", "tasks"]);
  const isMobile = useIsMobile();

  return (
    <ul className="flex flex-col">
      {LINE_ORDER.map((kind) => (
        <li
          className="border-border flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4 not-first:border-t first:pt-0"
          key={kind}
        >
          <div className="flex min-w-0 flex-1 basis-52 flex-col">
            <span className="text-body-default flex items-center gap-2 font-medium">
              {t(`tasks:lines.${kind}`)}
              {lines[kind].enabled ? null : <Badge variant="secondary">{t("lines.modes.off")}</Badge>}
            </span>
            <span className="text-mute">{t(`lines.about.${kind}`)}</span>
          </div>
          <ToggleGroup
            aria-label={t(`tasks:lines.${kind}`)}
            className="max-md:w-full"
            onValueChange={(level: LineLevel | "") => {
              /** Clicking the chosen one would leave none chosen. */
              if (level) onChange({ ...lines, [kind]: { ...lines[kind], level: Number(level) } });
            }}
            orientation={isMobile ? "vertical" : "horizontal"}
            type="single"
            value={lineLevel(lines[kind])}
            variant="outline"
          >
            {LEVELS.map((level) => (
              <ToggleGroupItem className={ITEM} key={level} value={level}>
                {t(`lines.modes.${level}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </li>
      ))}
    </ul>
  );
}
