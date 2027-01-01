import {
  Button,
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
  Progress,
  Skeleton,
  toast
} from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import { formatClockTime, formatDateTime } from "@szumworks/shared/i18n/language";
import type { ClaudeExtraUsage, ClaudeLimit, ClaudeUsage as Usage } from "@szumworks/shared/schemas/claude-usage";
import { ClaudeUsageStatus } from "@szumworks/shared/types/claude-usage";
import { useMutation, useQuery } from "@tanstack/react-query";
import { GaugeIcon, RefreshCwIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { live, queries, queryClient, unwrap } from "~/api/queries";
import { getClaudeUsage } from "../api/claude-usage";

import { formatMoney, headlineLimits, limitLabel, shortLimitLabel, timeLeft } from "../utils/usage-text";

const REFRESH_MS = 5 * 60_000;

/** Claude's own reading of a limit. A severity it does not know looks normal. */
const BAR_BY_SEVERITY: Record<string, string> = {
  critical: "*:data-[slot=progress-indicator]:bg-error",
  warning: "*:data-[slot=progress-indicator]:bg-warning"
};

const TEXT_BY_SEVERITY: Record<string, string> = { critical: "text-error", warning: "text-warning-text" };

function percentText(percent: number): string {
  return `${Math.round(percent)}%`;
}

type HeadlineProps = {
  limits: Array<ClaudeLimit>;
};

/** Hidden from screen readers: the button's label says the same. */
function Headline({ limits }: HeadlineProps) {
  return headlineLimits(limits).map((limit, index) => (
    <span
      aria-hidden="true"
      className={cn("flex items-center gap-2", index > 0 && "max-md:hidden")}
      key={`${limit.kind}-${limit.scope}`}
    >
      <span className="text-muted-foreground">{shortLimitLabel(limit)}</span>
      <Progress className={cn("w-12 max-sm:hidden", BAR_BY_SEVERITY[limit.severity])} value={limit.percent} />
      <span className={cn("tabular-nums", TEXT_BY_SEVERITY[limit.severity])}>{percentText(limit.percent)}</span>
    </span>
  ));
}

type MeterProps = {
  label: string;
  value: string;
  percent: number | null;
  severity?: string;
  hint?: string | null;
};

function Meter({ label, value, percent, severity = "", hint }: MeterProps) {
  const id = React.useId();

  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-4">
        <span id={id}>{label}</span>
        <span className={cn("tabular-nums", TEXT_BY_SEVERITY[severity])}>{value}</span>
      </div>
      {percent === null ? null : (
        <Progress aria-labelledby={id} className={BAR_BY_SEVERITY[severity]} value={Math.min(100, percent)} />
      )}
      {hint ? <span className="text-muted-foreground text-body-xs">{hint}</span> : null}
    </li>
  );
}

type LimitMeterProps = {
  limit: ClaudeLimit;
  now: number;
};

function LimitMeter({ limit, now }: LimitMeterProps) {
  const { t } = useTranslation("claudeUsage");
  const left = limit.resetsAt ? timeLeft(limit.resetsAt, now) : null;
  const reset =
    left && limit.resetsAt ? t("resets", { date: formatDateTime(limit.resetsAt, "short"), left }) : t("resetDone");

  return (
    <Meter
      hint={limit.resetsAt ? reset : null}
      label={limitLabel(limit)}
      percent={limit.percent}
      severity={limit.severity}
      value={percentText(limit.percent)}
    />
  );
}

type ExtraUsageMeterProps = {
  extraUsage: ClaudeExtraUsage;
};

function ExtraUsageMeter({ extraUsage: { currency, enabled, limit, percent, used } }: ExtraUsageMeterProps) {
  const { t } = useTranslation("claudeUsage");
  const spent = formatMoney(used ?? 0, currency);

  return (
    <Meter
      hint={enabled ? null : t("extraOff")}
      label={t("extra")}
      percent={enabled ? percent : null}
      value={limit === null ? spent : t("spentOf", { limit: formatMoney(limit, currency), spent })}
    />
  );
}

type UsageDetailsProps = {
  usage: Usage | undefined;
};

function UsageDetails({ usage }: UsageDetailsProps) {
  const { t } = useTranslation("claudeUsage");
  /** The popover mounts this each time it opens. */
  const [now] = React.useState(Date.now);

  if (usage?.status === ClaudeUsageStatus.SIGNED_OUT) {
    return (
      <PopoverDescription>
        {t("signedOut")} <code className="text-code">claude auth login</code>
      </PopoverDescription>
    );
  }
  if (usage?.status !== ClaudeUsageStatus.OK) return <PopoverDescription>{t("unavailable")}</PopoverDescription>;
  if (usage.limits.length === 0 && !usage.extraUsage) return <PopoverDescription>{t("none")}</PopoverDescription>;
  return (
    <ul className="flex flex-col gap-4">
      {usage.limits.map((limit) => (
        <LimitMeter key={`${limit.kind}-${limit.scope}`} limit={limit} now={now} />
      ))}
      {usage.extraUsage ? <ExtraUsageMeter extraUsage={usage.extraUsage} /> : null}
    </ul>
  );
}

/** The limits of the user's Claude plan, on every page. */
export function ClaudeUsage() {
  const { t } = useTranslation("claudeUsage");
  const titleId = React.useId();
  const { data: usage, status } = useQuery({ ...queries.claudeUsage(), ...live(REFRESH_MS) });
  const refresh = useMutation({
    mutationFn: () => unwrap(getClaudeUsage({ refresh: true })),
    onError: (error) => toast.error(error.message),
    onSuccess: (fresh) => queryClient.setQueryData(queries.claudeUsage().queryKey, fresh)
  });

  if (status === "pending") return <Skeleton className="h-4 w-24 md:w-52" />;

  const limits = usage?.limits ?? [];
  const summary = headlineLimits(limits).map((limit) => `${limitLabel(limit)} ${percentText(limit.percent)}`);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button aria-label={[t("title"), ...summary].join(", ")} className="gap-4" size="sm" variant="ghost">
          {limits.length > 0 ? (
            <Headline limits={limits} />
          ) : (
            <span className="text-muted-foreground flex items-center gap-2">
              <GaugeIcon />
              <span className="max-sm:hidden">{t("title")}</span>
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-labelledby={titleId} className="w-80 gap-4 p-4">
        <PopoverHeader className="flex-row items-center justify-between">
          <PopoverTitle id={titleId}>{t("title")}</PopoverTitle>
          <span className="flex items-center gap-2">
            {usage ? (
              <span className="text-muted-foreground text-body-xs">
                {t("readAt", { time: formatClockTime(usage.readAt) })}
              </span>
            ) : null}
            <Button
              aria-label={t("refresh")}
              loading={refresh.isPending}
              onClick={() => refresh.mutate()}
              size="icon-xs"
              variant="ghost"
            >
              <RefreshCwIcon />
            </Button>
          </span>
        </PopoverHeader>
        <UsageDetails usage={usage} />
      </PopoverContent>
    </Popover>
  );
}
