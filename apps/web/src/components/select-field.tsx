import { Field, FieldDescription, FieldLabel, Select, SelectContent, SelectItem } from "@szum-tech/design-system";
import * as React from "react";

import { FieldRow } from "./field-row.tsx";

type SelectFieldProps = {
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onValueChange(value: string): void;
  disabled?: boolean;
  description?: string;
  /** Lays the field out as a `FieldRow`. */
  row?: boolean;
};

export function SelectField({
  label,
  value,
  options,
  onValueChange,
  disabled = false,
  description,
  row = false
}: SelectFieldProps) {
  const id = React.useId();
  const select = (
    <Select disabled={disabled} id={id} onValueChange={onValueChange} value={value}>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return row ? (
    <FieldRow controlId={id} description={description} label={label}>
      {select}
    </FieldRow>
  ) : (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {select}
      {description ? <FieldDescription>{description}</FieldDescription> : null}
    </Field>
  );
}
