import { Button, Card, CardAction, CardContent, CardHeader, CardTitle } from "@szum-tech/design-system";
import { EVALUATED_FLOWS } from "@szumworks/shared/constants/evaluation";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { EditedFlow } from "@szumworks/shared/schemas/flow";
import type { Member } from "@szumworks/shared/schemas/team";
import { VariantKind } from "@szumworks/shared/types/evaluation";
import { useTranslation } from "react-i18next";
import { SelectField } from "~/components/ui/select-field";
import { TextAreaField } from "~/components/ui/text-fields";
import { MODEL_ORDER } from "~/features/team/constants/labels";
import { flowName } from "~/utils/flow-name";

import { baseOptions, type VariantValues } from "../utils/evaluation-values";

type VariantFieldsProps = {
  number: number;
  value: VariantValues;
  members: Array<Member>;
  catalog: AgentCatalog;
  flows: ReadonlyArray<EditedFlow>;
  onChange(value: VariantValues): void;
  onRemove(): void;
};

/** One way the team differs from what it is now. */
export function VariantFields({ number, value, members, catalog, flows, onChange, onRemove }: VariantFieldsProps) {
  const { t } = useTranslation(["evaluations", "common", "statistics"]);
  const member = members.find((item) => item.id === value.memberId);
  const versions = flows.find((item) => item.flow === value.flow)?.versions ?? [];
  const unchanged = { label: t("form.unchanged"), value: "" };

  function set(changes: Partial<VariantValues>): void {
    onChange({ ...value, ...changes });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h3>{t("form.variant", { number })}</h3>
        </CardTitle>
        <CardAction>
          <Button aria-label={t("form.removeVariant", { number })} onClick={onRemove} size="sm" variant="outline">
            {t("removeCase")}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <SelectField
            label={t("form.kind")}
            onValueChange={(kind) => set({ kind: kind as VariantValues["kind"], version: "" })}
            options={[VariantKind.MEMBER, VariantKind.VERSION, VariantKind.NO_TESTER, VariantKind.FLOW].map((kind) => ({
              label: t(`form.kinds.${kind}`),
              value: kind
            }))}
            value={value.kind}
          />
          {value.kind === VariantKind.FLOW ? (
            <>
              <SelectField
                label={t("form.flow")}
                onValueChange={(flow) => set({ flow: flow as VariantValues["flow"], version: "" })}
                options={EVALUATED_FLOWS.map((flow) => ({ label: flowName(flow), value: flow }))}
                value={value.flow}
              />
              <SelectField
                description={t("form.flowHint")}
                label={t("form.version")}
                onValueChange={(version) => set({ version })}
                options={versions.map(({ version }) => ({ label: String(version), value: String(version) }))}
                value={value.version}
              />
            </>
          ) : null}
          {value.kind === VariantKind.NO_TESTER || value.kind === VariantKind.FLOW ? null : (
            <SelectField
              label={t("statistics:member")}
              onValueChange={(memberId) => set({ base: "", description: null, memberId, model: "", version: "" })}
              options={members.map((item) => ({ label: item.settings.name, value: item.id }))}
              value={value.memberId}
            />
          )}
          {value.kind === VariantKind.VERSION && member ? (
            <SelectField
              label={t("form.version")}
              onValueChange={(version) => set({ version })}
              options={member.versions.map(({ version }) => ({ label: String(version), value: String(version) }))}
              value={value.version}
            />
          ) : null}
          {value.kind === VariantKind.MEMBER && member ? (
            <>
              <SelectField
                label={t("common:model")}
                onValueChange={(model) => set({ model: model === "unchanged" ? "" : model })}
                options={[
                  { label: unchanged.label, value: "unchanged" },
                  ...MODEL_ORDER.map((model) => ({ label: model, value: model }))
                ]}
                value={value.model || "unchanged"}
              />
              <SelectField
                label={t("form.base")}
                onValueChange={(base) => set({ base: base === "unchanged" ? "" : base })}
                options={[{ label: unchanged.label, value: "unchanged" }, ...baseOptions(catalog)]}
                value={value.base || "unchanged"}
              />
            </>
          ) : null}
        </div>
        {value.kind === VariantKind.MEMBER && member ? (
          <TextAreaField
            label={t("form.description")}
            onValueChange={(description) => set({ description })}
            value={value.description ?? member.settings.description}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}
