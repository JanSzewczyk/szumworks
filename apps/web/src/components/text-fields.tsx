import { Field, FieldDescription, FieldLabel, Input, Textarea } from "@szum-tech/design-system";
import * as React from "react";

type TextFieldProps = {
  label: string;
  value: string;
  onValueChange(value: string): void;
  description?: string;
  placeholder?: string;
};

export function TextField({ label, value, onValueChange, description, placeholder }: TextFieldProps) {
  const id = React.useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} onChange={(event) => onValueChange(event.target.value)} placeholder={placeholder} value={value} />
      {description ? <FieldDescription>{description}</FieldDescription> : null}
    </Field>
  );
}

export function TextAreaField({ label, value, onValueChange, description, placeholder }: TextFieldProps) {
  const id = React.useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Textarea
        id={id}
        onChange={(event) => onValueChange(event.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        value={value}
      />
      {description ? <FieldDescription>{description}</FieldDescription> : null}
    </Field>
  );
}
