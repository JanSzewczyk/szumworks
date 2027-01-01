import { toast } from "@szum-tech/design-system";

import { ui } from "~/i18n/index.ts";

export async function copyPrompt(prompt: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(prompt);
    toast.success(ui().tasks.copied);
  } catch {
    toast.error(ui().tasks.copyRefused);
  }
}
