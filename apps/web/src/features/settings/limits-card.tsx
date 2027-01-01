import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, toast } from "@szum-tech/design-system";
import { type Limits, LimitsSchema, MemberModel } from "@szumworks/shared";
import * as React from "react";

import { saveMemberDefaults } from "~/api/team.ts";
import { SelectField } from "~/components/select-field.tsx";
import { NumberField } from "~/components/text-fields.tsx";

type LimitsCardProps = {
  limits: Limits;
};

export function LimitsCard({ limits }: LimitsCardProps) {
  const [model, setModel] = React.useState<string>(limits.model);
  const [maxTurns, setMaxTurns] = React.useState(limits.maxTurns);
  const [timeout, setTimeoutMinutes] = React.useState(limits.timeoutMinutes);
  const [cost, setCost] = React.useState(limits.maxCostUsd);
  const [saving, setSaving] = React.useState(false);

  async function save(): Promise<void> {
    const parsed = LimitsSchema.safeParse({
      model,
      maxTurns,
      timeoutMinutes: timeout,
      maxCostUsd: cost
    });
    if (!parsed.success) {
      toast.error("Limity muszą być dodatnimi liczbami, a tury i minuty całkowitymi.");
      return;
    }
    setSaving(true);
    const [error] = await saveMemberDefaults(parsed.data);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success("Zapisano wartości domyślne");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Wartości domyślne członków</CardTitle>
        <CardDescription>Obowiązują, gdy ani wzorzec, ani projekt nie mówi inaczej.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-4">
          <SelectField
            label="Model"
            onValueChange={setModel}
            options={Object.values(MemberModel).map((value) => ({ value, label: value }))}
            value={model}
          />
          <NumberField label="Limit tur" onValueChange={setMaxTurns} value={maxTurns} />
          <NumberField label="Limit czasu (min)" onValueChange={setTimeoutMinutes} value={timeout} />
          <NumberField label="Limit kosztu (USD)" onValueChange={setCost} value={cost} />
        </div>
        <Button className="self-start" loading={saving} onClick={() => void save()} variant="outline">
          Zapisz wartości domyślne
        </Button>
      </CardContent>
    </Card>
  );
}
