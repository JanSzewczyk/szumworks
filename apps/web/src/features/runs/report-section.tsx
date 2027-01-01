import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Item,
  ItemContent,
  ItemGroup,
  ItemTitle
} from "@szum-tech/design-system";
import type { RunDetails } from "@szumworks/shared/schemas/run";
import { FindingSeverity } from "@szumworks/shared/types/run";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

type ReportSectionProps = {
  details: Pick<RunDetails, "cards" | "steps">;
};

/** What a run without a change leaves behind: its findings and the tasks it proposes. */
export function ReportSection({ details: { cards, steps } }: ReportSectionProps) {
  const { t } = useTranslation("runs");
  const result = steps.findLast((step) => step.result)?.result;
  const findings = (result?.findings ?? []).toSorted(
    (a, b) => Number(b.severity === FindingSeverity.BLOCKING) - Number(a.severity === FindingSeverity.BLOCKING)
  );

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("report.title")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-body-default wrap-anywhere whitespace-pre-wrap">{result?.notes || t("report.none")}</p>
          {findings.length > 0 ? (
            <ul className="flex flex-col gap-3">
              {findings.map((finding) => (
                <li
                  className="border-border flex flex-col gap-2 rounded border p-4"
                  key={`${finding.file ?? ""}:${finding.text}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={finding.severity === FindingSeverity.BLOCKING ? "warning" : "secondary"}>
                      {t(`report.severity.${finding.severity}`)}
                    </Badge>
                    {finding.file ? <span className="text-mute wrap-anywhere">{finding.file}</span> : null}
                  </div>
                  <p className="text-body-sm wrap-anywhere whitespace-pre-wrap">{finding.text}</p>
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>
      {cards.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("report.cards")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ItemGroup>
              {cards.map((card) => (
                <Item key={card.taskId} role="listitem" variant="outline">
                  <ItemContent>
                    <ItemTitle className="wrap-anywhere">
                      {card.exists ? (
                        <Link className="text-primary-text" search={{ task: card.taskId }} to="/tasks">
                          {card.title}
                        </Link>
                      ) : (
                        t("report.removed", { title: card.title })
                      )}
                    </ItemTitle>
                  </ItemContent>
                </Item>
              ))}
            </ItemGroup>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
