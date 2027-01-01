import { Field, FieldLabel, Select, SelectContent, SelectItem } from "@szum-tech/design-system";
import * as React from "react";

type SelectFieldProps = {
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onValueChange(value: string): void;
  disabled?: boolean;
};

export function SelectField({ label, value, options, onValueChange, disabled = false }: SelectFieldProps) {
  const id = React.useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select disabled={disabled} id={id} onValueChange={onValueChange} value={value}>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
