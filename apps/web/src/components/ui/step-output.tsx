import { Button, toast } from "@szum-tech/design-system";
import type { GateStep } from "@szumworks/shared/schemas/project";
import { CopyIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

/** What went wrong stands at the end, so this much of it is shown first. */
const SHOWN_LINES = 15;

type StepOutputProps = Pick<GateStep, "exitCode" | "output">;

/** What a command of a gate printed: its end, and the whole once asked for. */
export function StepOutput({ exitCode, output }: StepOutputProps) {
  const { t } = useTranslation("projects");
  const [whole, setWhole] = React.useState(false);
  const lines = output.trimEnd().split("\n");
  const long = lines.length > SHOWN_LINES;
  const end = long && !whole;
  /** Without a context the sentence is about the whole output. */
  const context = end ? "end" : "";

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(output);
      toast.success(t("gate.panel.copied"));
    } catch {
      toast.error(t("gate.panel.copyRefused"));
    }
  }

  return (
    <div className="border-border mx-4 mt-2 mb-3 flex flex-col overflow-hidden rounded border">
      <div className="border-border bg-muted/50 flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
        <span className="text-body-sm">
          {exitCode === null
            ? t("gate.panel.output", { context })
            : t("gate.panel.exitCode", { code: exitCode, context })}
        </span>
        <div className="flex gap-1">
          <Button onClick={() => void copy()} size="xs" startIcon={<CopyIcon />} variant="ghost">
            {t("gate.panel.copy")}
          </Button>
          {long ? (
            <Button onClick={() => setWhole(!whole)} size="xs" variant="ghost">
              {whole ? t("gate.panel.showEnd") : t("gate.panel.showWhole")}
            </Button>
          ) : null}
        </div>
      </div>
      <pre className="bg-background text-code max-h-96 overflow-auto p-4 whitespace-pre-wrap">
        {end ? lines.slice(-SHOWN_LINES).join("\n") : lines.join("\n")}
      </pre>
    </div>
  );
}
