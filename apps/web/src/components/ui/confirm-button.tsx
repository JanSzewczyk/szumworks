import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button
} from "@szum-tech/design-system";
import { useTranslation } from "react-i18next";

type ConfirmButtonProps = {
  /** Names the action, on the button and in the dialog. */
  label: string;
  title: string;
  description: string;
  /** The view's main action instead of one that takes something away. */
  primary?: boolean;
  /** An action that takes nothing away and is not the view's main one. */
  harmless?: boolean;
  disabled?: boolean;
  onConfirm(): void;
};

export function ConfirmButton({
  label,
  title,
  description,
  primary = false,
  harmless = false,
  disabled = false,
  onConfirm
}: ConfirmButtonProps) {
  const { t } = useTranslation("common");
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button className="self-start" disabled={disabled} variant={primary ? "default" : "outline"}>
          {label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} variant={primary || harmless ? "default" : "error"}>
            {label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
