import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Select,
  SelectContent,
  SelectItem
} from "@szum-tech/design-system";
import * as React from "react";

import { FieldRow } from "./field-row";

type SelectFieldProps = {
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onValueChange(value: string): void;
  disabled?: boolean;
  /** Shown while `value` is empty. */
  placeholder?: string | undefined;
  description?: string;
  error?: { message?: string | undefined } | undefined;
  /** Lays the field out as a `FieldRow`. */
  row?: boolean;
  /** For a form library, which focuses the first invalid control. */
  ref?: React.Ref<HTMLButtonElement>;
};

export function SelectField({
  label,
  value,
  options,
  onValueChange,
  disabled = false,
  placeholder,
  description,
  error,
  row = false,
  ref
}: SelectFieldProps) {
  const id = React.useId();
  const errorId = `${id}-error`;
  const select = (
    <Select
      aria-describedby={error ? errorId : undefined}
      disabled={disabled}
      id={id}
      invalid={Boolean(error)}
      onValueChange={onValueChange}
      placeholder={placeholder}
      ref={ref}
      value={value}
    >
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
    <FieldRow controlId={id} description={description} error={error} errorId={errorId} label={label}>
      {select}
    </FieldRow>
  ) : (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {select}
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <FieldError errors={[error]} id={errorId} />
    </Field>
  );
}
