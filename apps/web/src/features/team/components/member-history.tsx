import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  toast
} from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { MemberStatistics } from "@szumworks/shared/schemas/statistics";
import type { Member } from "@szumworks/shared/schemas/team";
import { rateOf } from "@szumworks/shared/utils/statistics";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { queries, queryClient, unwrap } from "~/api/queries";
import { ConfirmButton } from "~/components/ui/confirm-button";
import { RunList } from "~/features/statistics/components/counted-runs";
import { RunsContext } from "~/features/statistics/components/runs-context";
import { formatPercent, formatUsd } from "~/utils/format";
import { restoreVersion } from "../api/team";

type VersionsTableProps = {
  versions: Member["versions"];
  statistics: MemberStatistics;
  onRestore(version: number): void;
};

export function VersionsTable({ versions, statistics, onRestore }: VersionsTableProps) {
  const { t } = useTranslation("team");
  const measured = new Map(statistics.versions.map((item) => [item.version, item]));
  const newest = Math.max(...versions.map((item) => item.version));

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("history.version")}</TableHead>
          <TableHead className="text-right">{t("history.runs")}</TableHead>
          <TableHead className="text-right">{t("history.approved")}</TableHead>
          <TableHead className="text-right">{t("history.cost")}</TableHead>
          <TableHead>{t("history.notes")}</TableHead>
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {versions.map((item) => {
          const results = measured.get(item.version);
          const rate = results ? rateOf(results.approved) : null;
          return (
            <TableRow key={item.version}>
              <TableCell>
                {item.version} {item.version === newest ? <Badge>{t("history.current")}</Badge> : null}
                <div className="text-mute">{formatDateTime(item.createdAt, "medium")}</div>
              </TableCell>
              <TableCell className="text-right">{results?.runs.length ?? 0}</TableCell>
              <TableCell className="text-right whitespace-nowrap">
                {results && rate !== null
                  ? `${formatPercent(rate)} (${results.approved.hits.length}/${results.approved.runs.length})`
                  : "–"}
              </TableCell>
              <TableCell className="text-right">
                {results?.costUsd.value == null ? "–" : formatUsd(results.costUsd.value)}
              </TableCell>
              <TableCell className="min-w-56 whitespace-normal">
                {results && results.notes.length > 0 ? (
                  <ul className="wrap-anywhere">
                    {results.notes.map((note) => (
                      <li key={note.text}>
                        {note.text} <span className="text-mute">{t("history.times", { times: note.runs.length })}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  "–"
                )}
              </TableCell>
              <TableCell className="text-right">
                {item.version === newest ? null : (
                  <ConfirmButton
                    description={t("history.restoreHint")}
                    harmless
                    label={t("history.restore")}
                    onConfirm={() => onRestore(item.version)}
                    title={t("history.restoreTitle", { number: item.version })}
                  />
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

type MemberHistoryProps = {
  member: Member;
  onRestored(member: Member): void;
};

/** What the member's work has come to, version by version, and the way back to an earlier one. */
export function MemberHistory({ member, onRestored }: MemberHistoryProps) {
  const { t } = useTranslation("team");
  const { data, error } = useQuery({ ...queries.memberStatistics(member.id), refetchOnMount: true });

  const restore = useMutation({
    mutationFn: (version: number) => unwrap(restoreVersion(member.id, version)),
    onError: (refusal) => toast.error(refusal.message),
    onSuccess(saved) {
      onRestored(saved);
      toast.success(t("history.restored"));
      return queryClient.invalidateQueries({ queryKey: queries.team(member.projectId).queryKey });
    }
  });

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("history.title")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {error ? <p className="text-error">{t("history.failed")}</p> : null}
          {data ? (
            <VersionsTable onRestore={restore.mutate} statistics={data} versions={member.versions} />
          ) : error ? null : (
            <Skeleton className="h-24 w-full" />
          )}
        </CardContent>
      </Card>
      {data && data.recent.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("history.recent")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <RunsContext value={data.runs}>
              <RunList ids={data.recent} />
            </RunsContext>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
