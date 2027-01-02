import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@szum-tech/design-system";
import type { Folder } from "@szumworks/shared/schemas/folder";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { SaveError } from "~/components/ui/save-error";
import { useFolder } from "../queries/use-folder";
import { useProjectsFolder } from "../queries/use-projects-folder";
import { FolderBrowser, type FolderBrowserProps } from "./folder-browser";

type PickerProps = Pick<FolderBrowserProps, "mode" | "ownPath"> & {
  /** Where to open; the main projects folder, or the home folder, without it. */
  start?: string | undefined;
  /** The dialog closes when this resolves, and shows why when it rejects. */
  onChoose(folder: Folder): unknown;
};

type FolderPickerDialogProps = PickerProps & {
  title: string;
  description: string;
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Where focus goes back to, when the opener is not a `DialogTrigger`. */
  returnFocusRef?: React.RefObject<HTMLElement | null>;
};

/** Mounted with the dialog, so each opening starts over. */
function Picker({ mode, ownPath, start, onChoose, onDone }: PickerProps & { onDone(): void }) {
  const { t } = useTranslation(["projects", "common"]);
  const main = useProjectsFolder();
  const [opened, setOpened] = React.useState<string | null>(start ?? null);
  const [selected, setSelected] = React.useState<Folder | null>(null);
  const [choosing, setChoosing] = React.useState(false);
  const [failure, setFailure] = React.useState<string>();

  const saved = main.data?.folder && !main.data.missing ? main.data.folder.path : "~";
  /** Waits for the setting, so the first folder shown is the right one. */
  const path = opened ?? (main.data || main.error ? saved : null);
  const folder = useFolder(path);
  const listing = folder.error ? undefined : folder.data;
  /** While the next folder is read, the one still shown is not a choice. */
  // biome-ignore lint/suspicious/noUnnecessaryConditions: the rule does not see that a placeholder changes the flag
  const choice = mode === "folder" ? (folder.isPlaceholderData ? null : (listing?.folder ?? null)) : selected;

  async function choose(chosen: Folder): Promise<void> {
    setChoosing(true);
    setFailure(undefined);
    try {
      await onChoose(chosen);
      onDone();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : String(error));
      setChoosing(false);
    }
  }

  return (
    <>
      <FolderBrowser
        error={folder.error?.message ?? null}
        listing={listing}
        mode={mode}
        onOpen={(next) => {
          setSelected(null);
          setOpened(next);
        }}
        onSelect={setSelected}
        ownPath={ownPath}
        selected={selected?.path ?? null}
      />
      <SaveError messages={[failure]} title={t("common:notSaved")} />
      <DialogFooter className="sm:justify-between">
        <DialogClose asChild>
          <Button disabled={choosing} type="button" variant="ghost">
            {t("common:cancel")}
          </Button>
        </DialogClose>
        <Button
          className="h-auto min-w-0 break-all whitespace-normal"
          disabled={!choice}
          loading={choosing}
          onClick={() => (choice ? void choose(choice) : undefined)}
          type="button"
        >
          {choice ? t("folders.choose", { folder: choice.label }) : t("folders.chooseNothing")}
        </Button>
      </DialogFooter>
    </>
  );
}

export function FolderPickerDialog({
  open,
  onOpenChange,
  returnFocusRef,
  title,
  description,
  ...picker
}: FolderPickerDialogProps) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        className="max-h-svh overflow-auto"
        onCloseAutoFocus={(event) => {
          if (!returnFocusRef?.current) return;
          event.preventDefault();
          returnFocusRef.current.focus();
        }}
        width="lg"
      >
        <DialogHeader className="border-border -mx-4 border-b px-4 pb-4">
          <DialogTitle className="text-heading-h3">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <Picker {...picker} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
