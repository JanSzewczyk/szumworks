import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  Timeline,
  TimelineConnector,
  TimelineContent,
  TimelineDescription,
  TimelineDot,
  TimelineHeader,
  TimelineItem,
  TimelineTime,
  TimelineTitle
} from "@szum-tech/design-system";
import { formatDateTime, getLanguage } from "@szumworks/shared/i18n/language";
import type { RunDetails, RunStep } from "@szumworks/shared/schemas/run";
import { RunFlow } from "@szumworks/shared/types/flow";
import { RunStatus } from "@szumworks/shared/types/run";
import { makesChange } from "@szumworks/shared/utils/flow";
import { useTranslation } from "react-i18next";
import { GateSteps } from "~/components/ui/gate-steps";
import { formatDuration, formatUsd } from "~/utils/format";
import { criterionViews, splitNotes } from "../utils/run-view";
import { CriterionRow } from "./criterion-row";
import { DocumentsTab } from "./documents-tab";
import { Notes } from "./notes";
import { ReportSection } from "./report-section";

type Talk = { id: string; at: string; title: string; text: string };

/** What the run and the user have said to each other, in order. */
function useTalks({ questions, decisions }: RunDetails): Array<Talk> {
  const { t } = useTranslation("runs");
  return [
    ...questions.flatMap(
      (question): Array<Talk> => [
        { at: question.askedAt, id: question.id, text: question.question, title: t("talks.question") },
        ...(question.answer === null
          ? []
          : [
              {
                at: question.answeredAt ?? question.askedAt,
                id: `${question.id}-answer`,
                text: question.answer,
                title: t("talks.answer")
              }
            ])
      ]
    ),
    ...decisions.map((decision) => ({
      at: decision.at,
      id: decision.at,
      text: decision.reason,
      title: decision.isAutomatic ? t("talks.automatic") : t(`talks.decisions.${decision.kind}`)
    }))
  ].sort((a, b) => a.at.localeCompare(b.at));
}

type WorkTableProps = {
  steps: Array<RunStep>;
  total: number;
};

/** Who worked, for how long and for how much. */
function WorkTable({ steps, total }: WorkTableProps) {
  const { t } = useTranslation("runs");
  // react-doctor-disable-next-line react-doctor/js-hoist-intl -- one for the whole table, in the language of this render
  const number = new Intl.NumberFormat(getLanguage());

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("work.step")}</TableHead>
          <TableHead>{t("work.member")}</TableHead>
          <TableHead className="text-right">{t("work.time")}</TableHead>
          <TableHead className="text-right">{t("work.tokensIn")}</TableHead>
          <TableHead className="text-right">{t("work.tokensOut")}</TableHead>
          <TableHead className="text-right">{t("cost")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {steps.map((step) => (
          <TableRow key={step.id}>
            <TableCell>
              {t(`steps.${step.kind}`)}
              {step.modulePath ? <div className="text-mute">{step.modulePath}</div> : null}
            </TableCell>
            <TableCell>
              {step.memberName}
              {step.model ? <div className="text-mute">{step.model}</div> : null}
            </TableCell>
            <TableCell className="text-right">
              {step.durationMs === null ? "–" : formatDuration(step.durationMs)}
            </TableCell>
            <TableCell className="text-right">
              {number.format(step.tokens.input + step.tokens.cacheRead + step.tokens.cacheWrite)}
            </TableCell>
            <TableCell className="text-right">{number.format(step.tokens.output)}</TableCell>
            <TableCell className="text-right">{formatUsd(step.costUsd)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell colSpan={5}>{t("work.total")}</TableCell>
          <TableCell className="text-right">{formatUsd(total)}</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}

type SectionProps = {
  title: string;
  children: React.ReactNode;
};

function Section({ title, children }: SectionProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  );
}

type ResultTabProps = {
  details: RunDetails;
};

function NotesSection({ details }: ResultTabProps) {
  const { t } = useTranslation("runs");
  const notes = splitNotes(details);

  return (
    <Section title={t("notes.title")}>
      {notes.current.length > 0 ? <Notes notes={notes.current} /> : <p className="text-mute">{t("notes.none")}</p>}
      {notes.earlier.length > 0 ? (
        <details>
          <summary className="text-small cursor-pointer">{t("notes.earlier")}</summary>
          <div className="mt-3">
            <Notes notes={notes.earlier} />
          </div>
        </details>
      ) : null}
    </Section>
  );
}

/** The documents to approve, with what was found wrong in them. */
function FeatureSections({ details }: ResultTabProps) {
  return (
    <>
      {details.notes.length > 0 ? <NotesSection details={details} /> : null}
      <DocumentsTab details={details} />
    </>
  );
}

function Outcome({ details }: ResultTabProps) {
  const { flow, status } = details.run;
  if (flow === RunFlow.FEATURE) return <FeatureSections details={details} />;
  return makesChange(flow) && status !== RunStatus.REPORTED ? (
    <ChangeSections details={details} />
  ) : (
    <ReportSection details={details} />
  );
}

/** What the user decides on: evidence for every criterion and the notes on the change. */
function ChangeSections({ details }: ResultTabProps) {
  const { t } = useTranslation("runs");
  const { run } = details;

  return (
    <>
      <Section title={t("criteria.title")}>
        {run.task.description ? (
          <p className="text-body-default wrap-anywhere whitespace-pre-wrap">{run.task.description}</p>
        ) : null}
        <ul className="flex flex-col gap-3">
          {criterionViews(details).map((criterion) => (
            <CriterionRow criterion={criterion} key={criterion.text} runId={run.id} />
          ))}
        </ul>
      </Section>
      <NotesSection details={details} />
    </>
  );
}

/** What came of the run, then the gate, the talks and the cost. */
export function ResultTab({ details }: ResultTabProps) {
  const { t } = useTranslation("runs");
  const { run, steps } = details;
  const talks = useTalks(details);
  const gate = steps.findLast((step) => step.gate && step.gate.length > 0);
  const work = steps.filter((step) => step.memberId !== null);

  return (
    <div className="flex flex-col gap-6">
      <Outcome details={details} />
      {gate?.gate ? (
        <Section title={t(`steps.${gate.kind}`)}>
          <GateSteps steps={gate.gate} />
        </Section>
      ) : null}
      {talks.length > 0 ? (
        <Section title={t("talks.title")}>
          <Timeline>
            {talks.map((talk) => (
              <TimelineItem key={talk.id}>
                <TimelineDot />
                <TimelineConnector />
                <TimelineContent className="min-w-0">
                  <TimelineHeader>
                    <TimelineTime dateTime={talk.at}>{formatDateTime(talk.at, "short")}</TimelineTime>
                    <TimelineTitle>{talk.title}</TimelineTitle>
                  </TimelineHeader>
                  {talk.text === "" ? null : (
                    <TimelineDescription className="wrap-anywhere whitespace-pre-wrap">{talk.text}</TimelineDescription>
                  )}
                </TimelineContent>
              </TimelineItem>
            ))}
          </Timeline>
        </Section>
      ) : null}
      {work.length > 0 ? (
        <Section title={t("work.title")}>
          <WorkTable steps={work} total={run.costUsd} />
        </Section>
      ) : null}
    </div>
  );
}
