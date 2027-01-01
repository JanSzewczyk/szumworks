import { toast } from "@szum-tech/design-system";

export async function copyPrompt(prompt: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(prompt);
    toast.success("Skopiowano polecenie dla Claude Code");
  } catch {
    toast.error("Przeglądarka nie pozwoliła skopiować");
  }
}
