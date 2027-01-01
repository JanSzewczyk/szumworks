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

type NumberFieldProps = {
  label: string;
  value: number;
  /** `NaN` while the text is not a number. */
  onValueChange(value: number): void;
};

/** Keeps the typed text, so "2." can become "2.5" instead of being rewritten to "2" on the way. */
export function NumberField({ label, value, onValueChange }: NumberFieldProps) {
  const [draft, setDraft] = React.useState({ text: String(value), value });
  /** A value changed from outside (a reset, another template) replaces the text. */
  if (!Object.is(draft.value, value)) setDraft({ text: String(value), value });

  function change(text: string): void {
    const parsed = text.trim() === "" ? Number.NaN : Number(text.replace(",", "."));
    setDraft({ text, value: parsed });
    onValueChange(parsed);
  }

  return <TextField label={label} onValueChange={change} value={draft.text} />;
}
