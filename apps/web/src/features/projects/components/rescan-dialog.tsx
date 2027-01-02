import {
  Button,
  Checkbox,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  Spinner
} from "@szum-tech/design-system";
import { type Project, ProjectInputSchema, type ScanResult } from "@szumworks/shared/schemas/project";
import { ArrowRightIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { SaveError } from "~/components/ui/save-error";
import type { ProjectChange } from "../schemas/project-form-values";
import { applyDifferences, type Difference, rescanDifferences } from "../utils/rescan";
import { ConflictsAlert } from "./conflicts-alert";
import { SourceText } from "./source-text";

type DifferenceRowProps = {
  difference: Difference;
  checked: boolean;
  disabled: boolean;
  onCheckedChange(checked: boolean): void;
};

function DifferenceRow({ difference, checked, disabled, onCheckedChange }: DifferenceRowProps) {
  const { t } = useTranslation("projects");
  const id = React.useId();
  const { area, module, title, from, to, source } = difference;

  function where(): string {
    if (area === "gate") return module ? t("rescan.where.gate", { module }) : t("rescan.where.repositoryGate");
    if (area === "prepare") return t("rescan.where.prepare");
    if (area === "start") return t("config.start");
    if (area === "env") return t("form.env");
    return module ?? "";
  }

  return (
    <li className="border-border flex items-start gap-4 py-4 not-first:border-t">
      <Checkbox
        aria-describedby={`${id}-detail`}
        checked={checked}
        className="mt-1"
        disabled={disabled}
        id={id}
        onCheckedChange={(next) => onCheckedChange(next === true)}
      />
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={id}>{t(`rescan.titles.${title}`)}</Label>
        <div className="flex flex-col gap-1.5" id={`${id}-detail`}>
          <span className="text-small">{where()}</span>
          <span className="flex flex-wrap items-center gap-2">
            {from === null ? null : (
              <del className="text-muted-foreground">
                <code className="text-code break-all whitespace-pre-wrap">{from}</code>
              </del>
            )}
            {from !== null && to !== null ? (
              <ArrowRightIcon aria-label={t("rescan.becomes")} className="text-muted-foreground size-4" role="img" />
            ) : null}
            {to === null ? null : <code className="text-code break-all whitespace-pre-wrap">{to}</code>}
          </span>
          <SourceText>{source}</SourceText>
        </div>
      </div>
    </li>
  );
}

type RescanDialogProps = {
  project: Project;
  /** `undefined` while the repository is being read. */
  scan: ScanResult | undefined;
  /** Why the repository could not be read. */
  error: string | null;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
  onClose(): void;
  /** Rejects when saving failed, and the dialog shows why. */
  onSave(change: ProjectChange): Promise<unknown>;
};

/** What a new scan found otherwise; only the chosen differences are saved. Mounted while it is open. */
export function RescanDialog({ project, scan: result, error, returnFocusRef, onClose, onSave }: RescanDialogProps) {
  const { t } = useTranslation(["projects", "common"]);
  const [switched, setSwitched] = React.useState<Record<string, boolean>>({});
  const [saving, setSaving] = React.useState(false);
  const [refusal, setRefusal] = React.useState<string>();
  /** As it was when the dialog opened: saving reloads the project before the dialog closes. */
  const [compared] = React.useState(() => ProjectInputSchema.parse(project));
  /** Without the model's answer the rest of the scan is empty, and comparing it would propose to drop everything. */
  const failed = error ?? result?.problem ?? null;
  const scan = failed === null ? result : undefined;
  const differences = scan ? rescanDifferences(compared, scan) : [];
  const chosen = differences.filter((difference) => switched[difference.id] ?? difference.chosen);
  const scanning = !(scan || failed);

  function heading(): { title: string; description: string } {
    if (failed) return { description: t("rescan.failedHint"), title: t("rescan.failed") };
    if (!scan) return { description: t("rescan.scanningHint"), title: t("rescan.scanning") };
    const values = { commit: scan.commit.slice(0, 7), ref: scan.ref };
    return differences.length === 0
      ? { description: t("rescan.sameHint", values), title: t("rescan.same") }
      : { description: t("rescan.foundHint", values), title: t("rescan.found", { count: differences.length }) };
  }

  async function accept(): Promise<void> {
    setSaving(true);
    setRefusal(undefined);
    try {
      await onSave((current) => applyDifferences(current, chosen));
      onClose();
    } catch (failure) {
      setRefusal(failure instanceof Error ? failure.message : String(failure));
      setSaving(false);
    }
  }

  const { title, description } = heading();

  return (
    <Dialog onOpenChange={(open) => (open || saving ? undefined : onClose())} open>
      <DialogContent
        onCloseAutoFocus={(event) => {
          /** There is no trigger: the dialog is opened from the header's menu or from a card. */
          event.preventDefault();
          returnFocusRef?.current?.focus();
        }}
        width="3xl"
      >
        <DialogHeader className="border-border -mx-4 border-b px-4 pb-4">
          <DialogTitle className="text-heading-h3">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {scanning ? (
          <div className="flex justify-center py-6">
            <Spinner aria-label={t("rescan.scanning")} className="text-primary-text size-6" />
          </div>
        ) : null}
        <SaveError messages={[failed ?? undefined]} title={t("rescan.failed")} />
        {scan ? <ConflictsAlert conflicts={scan.conflicts} /> : null}
        {differences.length > 0 ? (
          <ul className="-mx-4 flex max-h-[60vh] flex-col overflow-y-auto px-4">
            {differences.map((difference) => (
              <DifferenceRow
                checked={switched[difference.id] ?? difference.chosen}
                difference={difference}
                disabled={saving}
                key={difference.id}
                onCheckedChange={(checked) => setSwitched((current) => ({ ...current, [difference.id]: checked }))}
              />
            ))}
          </ul>
        ) : null}
        <SaveError messages={[refusal]} title={t("common:notSaved")} />
        <DialogFooter className="sm:justify-between">
          <DialogClose asChild>
            <Button disabled={saving} variant="ghost">
              {differences.length > 0 || scanning ? t("common:cancel") : t("rescan.close")}
            </Button>
          </DialogClose>
          {differences.length > 0 ? (
            <Button disabled={chosen.length === 0} loading={saving} onClick={() => void accept()}>
              {t("rescan.accept", { count: chosen.length })}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
