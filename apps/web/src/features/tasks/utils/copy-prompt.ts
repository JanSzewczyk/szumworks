import { toast } from "@szum-tech/design-system";
import i18next from "i18next";

export async function copyPrompt(prompt: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(prompt);
    toast.success(i18next.t("tasks:copied"));
  } catch {
    toast.error(i18next.t("tasks:copyRefused"));
  }
}
