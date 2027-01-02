import { InputGroupAddon, InputGroupButton, Tooltip, TooltipContent, TooltipTrigger } from "@szum-tech/design-system";
import { FileCodeIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

/** An icon that shows, on hover or focus, the `file:line` a proposed value comes from. */
export function SourceHint({ source }: { source: string }) {
  const { t } = useTranslation("projects");

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <InputGroupButton aria-label={t("source")} size="icon-xs">
          <FileCodeIcon />
        </InputGroupButton>
      </TooltipTrigger>
      <TooltipContent>
        <span className="font-code break-all">{source}</span>
      </TooltipContent>
    </Tooltip>
  );
}

/** The same at the end of an `InputGroup`; nothing when the value has no source. */
export function SourceAddon({ source }: { source: string | null }) {
  return source ? (
    <InputGroupAddon align="inline-end">
      <SourceHint source={source} />
    </InputGroupAddon>
  ) : null;
}
