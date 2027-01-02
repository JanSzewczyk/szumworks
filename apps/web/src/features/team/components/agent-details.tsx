import type { MemberSettings } from "@szumworks/shared/schemas/team";
import { BaseKind } from "@szumworks/shared/types/team";
import { effectivePermissions } from "@szumworks/shared/utils/member";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { formatUsd } from "~/utils/format";
import { AgentState } from "./agent-state";

type DetailProps = {
  label: string;
  children: React.ReactNode;
};

function Detail({ label, children }: DetailProps) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="wrap-anywhere">{children}</dd>
    </>
  );
}

/** Each text is a sentence of its own in the form. */
function asList(texts: Array<string>): string {
  return texts.map((text, index) => (index === 0 ? text : text.charAt(0).toLowerCase() + text.slice(1))).join(", ");
}

type AgentDetailsProps = {
  /** With the defaults for what the agent leaves out. */
  settings: MemberSettings;
  /** What the catalog says about the base. */
  about: string | undefined;
  isBaseMissing: boolean;
};

/** Everything an agent is set to, to read. */
export function AgentDetails({ settings, about, isBaseMissing }: AgentDetailsProps) {
  const { t } = useTranslation(["team", "common"]);
  const { base, description, maxCostUsd, maxTurns, model, timeoutMinutes } = settings;
  const permissions = effectivePermissions(settings).map((permission) => t(`permissions.${permission}`));

  return (
    <dl className="text-body-sm border-border *:border-border grid max-w-4xl grid-cols-[10rem_minmax(0,1fr)] border-y *:py-3 max-sm:grid-cols-[7rem_minmax(0,1fr)] [&>*:nth-child(n+3)]:border-t">
      <Detail label={t("base")}>
        {base.kind === BaseKind.NONE ? (
          t("baseKinds.none")
        ) : (
          <div className="flex flex-col gap-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-code text-body-xs">{base.ref}</span>
              {isBaseMissing ? <AgentState mark={{ kind: "missing" }} /> : null}
            </div>
            {about ? <span className="text-small line-clamp-2">{about}</span> : null}
          </div>
        )}
      </Detail>
      {description ? (
        <Detail label={base.kind === BaseKind.NONE ? t("description") : t("instructions")}>
          <span className="whitespace-pre-line">{description}</span>
        </Detail>
      ) : null}
      <Detail label={t("common:model")}>{model}</Detail>
      <Detail label={t("limits.title")}>
        {[
          t("limits.turns", { count: maxTurns }),
          t("limits.minutes", { count: timeoutMinutes }),
          t("limits.cost", { cost: formatUsd(maxCostUsd) })
        ].join(", ")}
      </Detail>
      <Detail label={t("permissionsTitle")}>{asList(permissions) || t("noPermissions")}</Detail>
    </dl>
  );
}
