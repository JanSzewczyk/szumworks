import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@szum-tech/design-system";
import * as React from "react";
import { useTranslation } from "react-i18next";

type FormDialogProps = {
  title: string;
  hint: string;
  isSaving: boolean;
  /** Whether closing would lose something the user typed: then it asks first. */
  isDirty?: boolean;
  onSubmit(event: React.FormEvent): void;
  onClose(): void;
  /** There is no trigger that would get the focus back. */
  onReturnFocus(): void;
  /** Why it was not saved. Stays in sight however long the form is. */
  error?: React.ReactNode;
  children: React.ReactNode;
};

/** A form over its page. Open as long as it is rendered. */
export function FormDialog({
  title,
  hint,
  isSaving,
  isDirty = false,
  onSubmit,
  onClose,
  onReturnFocus,
  error,
  children
}: FormDialogProps) {
  const { t } = useTranslation("common");
  const [isAsking, setAsking] = React.useState(false);
  /** Where the user was when asked. */
  const lastFocus = React.useRef<Element | null>(null);

  function close(): void {
    if (isSaving) return;
    if (!isDirty) {
      onClose();
      return;
    }
    lastFocus.current = document.activeElement;
    setAsking(true);
  }

  return (
    <Dialog onOpenChange={(open) => (open ? undefined : close())} open>
      <DialogContent
        className="max-h-[calc(100%-2rem)] grid-rows-[auto_minmax(0,1fr)]"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onReturnFocus();
        }}
        /** A click beside the dialog would drop what was chosen. */
        onInteractOutside={(event) => event.preventDefault()}
        width="3xl"
      >
        <DialogHeader className="border-border -mx-4 border-b px-4 pb-4">
          <DialogTitle className="text-heading-h3 wrap-anywhere">{title}</DialogTitle>
          <DialogDescription>{hint}</DialogDescription>
        </DialogHeader>
        <form className="flex min-h-0 min-w-0 flex-col gap-4" noValidate onSubmit={onSubmit}>
          <div className="-mx-4 flex min-h-0 flex-col gap-6 overflow-y-auto px-4 py-1">{children}</div>
          {error}
          <DialogFooter className="sm:justify-between">
            <DialogClose asChild>
              <Button disabled={isSaving} variant="ghost">
                {t("cancel")}
              </Button>
            </DialogClose>
            <Button loading={isSaving} type="submit">
              {t("saveChanges")}
            </Button>
          </DialogFooter>
        </form>
        <AlertDialog onOpenChange={setAsking} open={isAsking}>
          <AlertDialogContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (lastFocus.current instanceof HTMLElement) lastFocus.current.focus();
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>{t("discard.title")}</AlertDialogTitle>
              <AlertDialogDescription>{t("discard.hint")}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("discard.stay")}</AlertDialogCancel>
              <AlertDialogAction onClick={onClose} variant="error">
                {t("discard.confirm")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
