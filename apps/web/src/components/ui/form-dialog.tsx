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

type FormDialogProps = Pick<React.ComponentProps<typeof DialogContent>, "width"> & {
  title: string;
  hint: string;
  /** For a hint that says only what is seen anyway. */
  isHintHidden?: boolean;
  isSaving: boolean;
  /** "Save changes" when left out. */
  submitLabel?: string;
  /** Whether closing would lose something the user typed: then it asks first. Asked when it is being closed. */
  hasChanges?(): boolean;
  /** Shows a button that leads to the step before. */
  onBack?: (() => void) | undefined;
  onSubmit(event: React.FormEvent): void;
  onClose(): void;
  /** There is no trigger that would get the focus back. */
  onReturnFocus(): void;
  /** Why it was not saved. Stays in sight however long the form is. */
  error?: React.ReactNode;
  /** One `FormDialogBody`, or something that scrolls by itself. */
  children: React.ReactNode;
};

/** The part that scrolls when the form is higher than the screen. */
export function FormDialogBody({ children }: { children: React.ReactNode }) {
  return <div className="-mx-4 flex min-h-0 flex-col gap-6 overflow-y-auto px-4 py-1">{children}</div>;
}

/** A form over its page. Open as long as it is rendered. */
export function FormDialog({
  title,
  hint,
  isHintHidden = false,
  isSaving,
  submitLabel,
  width = "3xl",
  hasChanges,
  onBack,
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
    if (!hasChanges?.()) {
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
        width={width}
      >
        <DialogHeader className="border-border -mx-4 border-b px-4 pb-4">
          <DialogTitle className="text-heading-h3 wrap-anywhere">{title}</DialogTitle>
          <DialogDescription className={isHintHidden ? "sr-only" : "wrap-anywhere"}>{hint}</DialogDescription>
        </DialogHeader>
        <form className="flex min-h-0 min-w-0 flex-col gap-4" noValidate onSubmit={onSubmit}>
          {children}
          {error}
          <DialogFooter className="sm:justify-between">
            <DialogClose asChild>
              <Button disabled={isSaving} variant="ghost">
                {t("cancel")}
              </Button>
            </DialogClose>
            <div className="flex gap-2 max-sm:flex-col-reverse">
              {onBack ? (
                <Button disabled={isSaving} onClick={onBack} variant="outline">
                  {t("back")}
                </Button>
              ) : null}
              <Button loading={isSaving} type="submit">
                {submitLabel ?? t("saveChanges")}
              </Button>
            </div>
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
