import {
  Badge,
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
import {
  FindingSeverity,
  makesChange,
  type ReviewNote,
  type RunDetails,
  RunStatus,
  type RunStep
} from "@szumworks/shared/run";
import { useTranslation } from "react-i18next";

import { formatDuration, formatUsd } from "~/components/format";
import { GateSteps } from "~/components/gate-steps";

import { ReportSection } from "./report-section";
import { type CriterionView, criterionViews, splitNotes } from "./run-view";

type CriterionRowProps = {
  criterion: CriterionView;
};

function CriterionRow({ criterion }: CriterionRowProps) {
  const { t } = useTranslation(["runs", "team"]);

  return (
    <li className="border-border flex flex-col gap-3 rounded border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="text-body-default min-w-0 flex-1 wrap-anywhere">{criterion.text}</span>
        {criterion.met === null ? (
          <Badge variant="outline">{t("criteria.unjudged")}</Badge>
        ) : (
          <Badge variant={criterion.met ? "success" : "error"}>
            {criterion.met ? t("criteria.met") : t("criteria.notMet")}
          </Badge>
        )}
      </div>
      {criterion.evidence.length > 0 ? (
        <dl className="flex flex-col gap-2">
          {criterion.evidence.map(({ step, role, met, text }) => (
            <div className="grid gap-x-4 gap-y-1 sm:grid-cols-[10rem_1fr]" key={role}>
              <dt className="text-mute">
                {step.memberName ?? t(`team:roles.${role}`)}
                {met ? null : ` (${t("criteria.notMet")})`}
              </dt>
              <dd className="text-body-sm wrap-anywhere whitespace-pre-wrap">{text}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </li>
  );
}

type NotesProps = {
  notes: Array<ReviewNote>;
};

function Notes({ notes }: NotesProps) {
  const { t } = useTranslation(["runs", "team"]);
  const sorted = notes.toSorted(
    (a, b) => Number(b.severity === FindingSeverity.BLOCKING) - Number(a.severity === FindingSeverity.BLOCKING)
  );

  return (
    <ul className="flex flex-col gap-3">
      {sorted.map((note) => (
        <li className="border-border flex flex-col gap-2 rounded border p-4" key={note.id}>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={note.severity === FindingSeverity.BLOCKING ? "error" : "secondary"}>
              {t(`notes.severity.${note.severity}`)}
            </Badge>
            <span className="text-mute wrap-anywhere">
              {t(`team:roles.${note.role}`)}
              {note.file ? `, ${note.file}${note.line === null ? "" : `:${note.line}`}` : ""}
            </span>
          </div>
          <p className="text-body-sm wrap-anywhere whitespace-pre-wrap">{note.text}</p>
        </li>
      ))}
    </ul>
  );
}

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
      title: t(`talks.decisions.${decision.kind}`)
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
            <TableCell>{t(`steps.${step.kind}`)}</TableCell>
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

/** What the user decides on: evidence for every criterion and the notes on the change. */
function ChangeSections({ details }: ResultTabProps) {
  const { t } = useTranslation("runs");
  const { run } = details;
  const notes = splitNotes(details);

  return (
    <>
      <Section title={t("criteria.title")}>
        {run.task.description ? (
          <p className="text-body-default wrap-anywhere whitespace-pre-wrap">{run.task.description}</p>
        ) : null}
        <ul className="flex flex-col gap-3">
          {criterionViews(details).map((criterion) => (
            <CriterionRow criterion={criterion} key={criterion.text} />
          ))}
        </ul>
      </Section>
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
      {makesChange(run.flow) && run.status !== RunStatus.REPORTED ? (
        <ChangeSections details={details} />
      ) : (
        <ReportSection details={details} />
      )}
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
