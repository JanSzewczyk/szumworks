import { Button } from "@szum-tech/design-system";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { MemberBase } from "@szumworks/shared/schemas/team";
import { BaseKind } from "@szumworks/shared/types/team";
import { suggestNames } from "@szumworks/shared/utils/agent-catalog";
import * as React from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";

import { SelectField } from "~/components/ui/select-field";
import { TextField } from "~/components/ui/text-fields";
import { BASE_KIND_ORDER } from "../constants/labels";

type AgentBaseFieldProps = {
  value: MemberBase;
  onChange(base: MemberBase): void;
  catalog: AgentCatalog;
  /** Whether the base that the agent has now is gone. One kept in a repository is not in this catalog, yet it is there. */
  isMissing: boolean;
  error: { message?: string | undefined } | undefined;
  /** What the form focuses when the base is wrong. */
  ref: React.Ref<HTMLButtonElement & HTMLInputElement & HTMLTextAreaElement>;
};

/** What the agent is made from, closed until the user wants another one. */
export function AgentBaseField({ value, onChange, catalog, isMissing, error, ref }: AgentBaseFieldProps) {
  const { t } = useTranslation("team");
  const [isOpen, setOpen] = React.useState(isMissing);
  const [current] = React.useState(value);
  const kindRef = React.useRef<HTMLButtonElement>(null);

  if (!isOpen) {
    return (
      <div className="border-border flex items-center justify-between gap-4 rounded border px-4 py-2.5">
        <div className="flex min-w-0 flex-col">
          <span className="text-small">{t("base")}</span>
          {value.kind === BaseKind.NONE ? (
            <span className="text-body-sm">{t("baseKinds.none")}</span>
          ) : (
            <span className="font-code text-body-xs wrap-anywhere">{value.ref}</span>
          )}
        </div>
        <Button
          aria-label={t("changeBaseLabel")}
          onClick={() => {
            /** The button goes away, and the focus with it. */
            flushSync(() => setOpen(true));
            kindRef.current?.focus();
          }}
          size="sm"
          variant="ghost"
        >
          {t("changeBase")}
        </Button>
      </div>
    );
  }

  const { kind, ref: name } = value;
  const isFromCatalog = kind === BaseKind.AGENT || kind === BaseKind.SKILL;
  const entries = catalog.entries.filter((entry) => entry.kind === kind);
  const names = [...new Set(entries.map((entry) => entry.name))];
  const isListed = name === "" || names.includes(name);
  const isCurrent = kind === current.kind && name === current.ref;
  const suggestions = isFromCatalog && !isListed ? suggestNames(name, kind, catalog.entries) : [];
  const unknown = `${t("unknownName")}${suggestions.length > 0 ? t("maybe", { names: suggestions.join(", ") }) : ""}`;
  const about = entries.find((entry) => entry.name === name)?.description.slice(0, 200);

  return (
    <div className="grid items-start gap-4 sm:grid-cols-2">
      <SelectField
        label={t("baseKind")}
        onValueChange={(next) => onChange({ kind: next as BaseKind, ref: "" })}
        options={BASE_KIND_ORDER.map((item) => ({ label: t(`baseKinds.${item}`), value: item }))}
        ref={kindRef}
        value={kind}
      />
      {isFromCatalog ? (
        <SelectField
          description={isListed || (isCurrent && !isMissing) ? about : unknown}
          error={error}
          label={t("base")}
          onValueChange={(next) => onChange({ kind, ref: next })}
          options={(isListed ? names : [name, ...names]).map((item) => ({ label: item, value: item }))}
          ref={ref}
          value={name}
        />
      ) : null}
      {kind === BaseKind.COMMAND ? (
        <TextField
          error={error}
          label={t("command")}
          onValueChange={(next) => onChange({ kind, ref: next })}
          placeholder="npm run generate"
          ref={ref}
          value={name}
        />
      ) : null}
    </div>
  );
}
