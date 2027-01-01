import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, toast } from "@szum-tech/design-system";
import { type Limits, LimitsSchema, MemberModel } from "@szumworks/shared";
import * as React from "react";

import { saveMemberDefaults } from "~/api/team.ts";
import { SelectField } from "~/components/select-field.tsx";
import { TextField } from "~/components/text-fields.tsx";

type LimitsCardProps = {
  limits: Limits;
};

export function LimitsCard({ limits }: LimitsCardProps) {
  const [model, setModel] = React.useState<string>(limits.model);
  const [maxTurns, setMaxTurns] = React.useState(String(limits.maxTurns));
  const [timeout, setTimeoutMinutes] = React.useState(String(limits.timeoutMinutes));
  const [cost, setCost] = React.useState(String(limits.maxCostUsd));
  const [saving, setSaving] = React.useState(false);

  async function save(): Promise<void> {
    const parsed = LimitsSchema.safeParse({
      model,
      maxTurns: Number(maxTurns),
      timeoutMinutes: Number(timeout),
      maxCostUsd: Number(cost)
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
          <TextField label="Limit tur" onValueChange={setMaxTurns} value={maxTurns} />
          <TextField label="Limit czasu (min)" onValueChange={setTimeoutMinutes} value={timeout} />
          <TextField label="Limit kosztu (USD)" onValueChange={setCost} value={cost} />
        </div>
        <Button className="self-start" loading={saving} onClick={() => void save()} variant="outline">
          Zapisz wartości domyślne
        </Button>
      </CardContent>
    </Card>
  );
}
