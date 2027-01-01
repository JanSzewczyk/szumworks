import { type Check, CheckKind, CheckOutcome } from "@szumworks/shared";

export const CHECK_LABELS: Record<CheckKind, string> = {
  [CheckKind.DEPENDABOT]: "Czekające PR-y Dependabota",
  [CheckKind.CI]: "Czerwone CI na głównej gałęzi",
  [CheckKind.SECURITY]: "Alerty bezpieczeństwa",
  [CheckKind.GATE]: "Bramka na świeżej głównej gałęzi",
  [CheckKind.NAMES]: "Nieaktualne nazwy agentów"
};

export const INTERVAL_LABELS: Record<number, string> = {
  60: "Co godzinę",
  360: "Co 6 godzin",
  1440: "Codziennie",
  10080: "Raz w tygodniu"
};

const OUTCOMES = {
  [CheckOutcome.OK]: { label: "W porządku", variant: "success" },
  [CheckOutcome.PROBLEM]: { label: "Problem", variant: "error" },
  [CheckOutcome.UNKNOWN]: { label: "Nie udało się", variant: "warning" }
} as const;

export function checkState({ running, outcome }: Check) {
  if (running) return { label: "Trwa", variant: "primary" } as const;
  return outcome ? OUTCOMES[outcome] : ({ label: "Jeszcze nie było", variant: "default" } as const);
}

const DATE = new Intl.DateTimeFormat("pl-PL", { dateStyle: "short", timeStyle: "short" });

export function formatTime(value: string | null): string {
  return value ? DATE.format(new Date(value)) : "–";
}
