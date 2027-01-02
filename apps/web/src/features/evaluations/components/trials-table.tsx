import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  ToggleGroup,
  ToggleGroupItem
} from "@szum-tech/design-system";
import type { Judgement, Trial } from "@szumworks/shared/schemas/evaluation";
import type { GateStep } from "@szumworks/shared/schemas/project";
import { GateStatus } from "@szumworks/shared/types/project";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { GateSteps } from "~/components/ui/gate-steps";
import { OUTCOME_VARIANTS } from "../constants/labels";
import { transcriptUrl } from "../utils/transcript-url";

function isGreen(steps: Array<GateStep>): boolean {
  return steps.every((step) => step.status === GateStatus.PASSED);
}

type JudgeCellProps = {
  judgement: Judgement;
  runId: string;
};

function JudgeCell({ judgement, runId }: JudgeCellProps) {
  const { t } = useTranslation("evaluations");
  const met = judgement.criteria.filter((item) => item.met).length;

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button className="h-auto p-0" variant="link">
          {t("judged", { met, total: judgement.criteria.length })}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-svh overflow-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("judgedTitle")}</DialogTitle>
          <DialogDescription>{t("form.judgeHint")}</DialogDescription>
        </DialogHeader>
        <ul className="flex flex-col gap-3">
          {judgement.criteria.map((item) => (
            <li className="flex flex-col items-start gap-1" key={item.criterion}>
              <div className="flex gap-2">
                <span className="font-medium">{t("criterion", { number: item.criterion })}</span>
                <Badge variant={item.met ? "success" : "error"}>{t(item.met ? "met" : "notMet")}</Badge>
              </div>
              <p className="text-mute wrap-anywhere">{item.evidence}</p>
            </li>
          ))}
        </ul>
        <a
          className="text-primary-text"
          href={transcriptUrl(runId, judgement.transcriptPath)}
          rel="noreferrer"
          target="_blank"
        >
          {t("judgeTranscript")}
        </a>
      </DialogContent>
    </Dialog>
  );
}

function ChecksCell({ trial }: { trial: Trial }) {
  const { t } = useTranslation("evaluations");

  if (trial.gate === null) return "–";
  return (
    <div className="flex flex-col items-start gap-1">
      <span className={trial.gate ? undefined : "text-error"}>{t(trial.gate ? "gate.green" : "gate.red")}</span>
      {trial.tests ? (
        <Dialog>
          <DialogTrigger asChild>
            <Button className="h-auto p-0" variant="link">
              {t(isGreen(trial.tests) ? "hidden.green" : "hidden.red")}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-svh overflow-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>{t("tests")}</DialogTitle>
              <DialogDescription>{trial.title}</DialogDescription>
            </DialogHeader>
            <GateSteps steps={trial.tests} />
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}

type TrialsTableProps = {
  trials: Array<Trial>;
  onVerdict(id: string, isAccepted: boolean | null): void;
};

export function TrialsTable({ trials, onVerdict }: TrialsTableProps) {
  const { t } = useTranslation(["evaluations", "runs"]);

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("case")}</TableHead>
          <TableHead className="text-right">{t("variant")}</TableHead>
          <TableHead className="text-right">{t("trial")}</TableHead>
          <TableHead>{t("outcome")}</TableHead>
          <TableHead>{t("checks")}</TableHead>
          <TableHead>{t("judge")}</TableHead>
          <TableHead>{t("yourVerdict")}</TableHead>
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {trials.map((trial) => (
          <TableRow key={trial.id}>
            <TableCell className="min-w-48 whitespace-normal">{trial.title}</TableCell>
            <TableCell className="text-right">{trial.variant + 1}</TableCell>
            <TableCell className="text-right">{trial.number}</TableCell>
            <TableCell>
              <Badge variant={trial.outcome ? OUTCOME_VARIANTS[trial.outcome] : "secondary"}>
                {t(`outcomes.${trial.outcome ?? "waiting"}`)}
              </Badge>
              {trial.reason ? (
                <div className="text-mute max-w-64 whitespace-normal">{t(`runs:failures.${trial.reason.code}`)}</div>
              ) : null}
            </TableCell>
            <TableCell>
              <ChecksCell trial={trial} />
            </TableCell>
            <TableCell>
              {trial.judgement && trial.runId ? <JudgeCell judgement={trial.judgement} runId={trial.runId} /> : "–"}
            </TableCell>
            <TableCell>
              {trial.outcome && trial.runId ? (
                <ToggleGroup
                  aria-label={t("verdictOf", {
                    number: trial.number,
                    title: trial.title,
                    variant: trial.variant + 1
                  })}
                  onValueChange={(value) => onVerdict(trial.id, value === "" ? null : value === "yes")}
                  type="single"
                  value={trial.userVerdict === null ? "" : trial.userVerdict ? "yes" : "no"}
                  variant="outline"
                >
                  <ToggleGroupItem value="yes">{t("yes")}</ToggleGroupItem>
                  <ToggleGroupItem value="no">{t("no")}</ToggleGroupItem>
                </ToggleGroup>
              ) : (
                "–"
              )}
            </TableCell>
            <TableCell>
              {trial.runId ? (
                <Link className="text-primary-text" params={{ runId: trial.runId }} to="/evaluations/runs/$runId">
                  {t("openRun")}
                </Link>
              ) : null}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
