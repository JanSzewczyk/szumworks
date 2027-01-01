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
  onConfirm(): void;
};

export function ConfirmButton({ label, title, description, onConfirm }: ConfirmButtonProps) {
  const { t } = useTranslation("common");
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button className="self-start" variant="outline">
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
          <AlertDialogAction onClick={onConfirm} variant="error">
            {label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
