import { Field, FieldDescription, FieldError, FieldLabel, Input, Textarea } from "@szum-tech/design-system";
import * as React from "react";

import { FieldRow } from "./field-row";

type TextFieldProps = {
  label: string;
  value: string;
  onValueChange(value: string): void;
  description?: string;
  placeholder?: string;
  error?: { message?: string | undefined } | undefined;
  /** For a form library: it names the control and focuses the first invalid one. */
  name?: string;
  onBlur?(): void;
  ref?: React.Ref<HTMLInputElement & HTMLTextAreaElement>;
};

type RowProps = {
  /** Lays the field out as a `FieldRow`, a `short` one for a value of a few characters. */
  row?: boolean | "short";
};

export function TextField({
  label,
  onValueChange,
  description,
  error,
  row = false,
  ...control
}: TextFieldProps & RowProps) {
  const id = React.useId();
  const errorId = `${id}-error`;
  const input = (
    <Input
      {...control}
      aria-describedby={error ? errorId : undefined}
      id={id}
      invalid={Boolean(error)}
      onChange={(event) => onValueChange(event.target.value)}
    />
  );

  return row ? (
    <FieldRow
      controlId={id}
      description={description}
      error={error}
      errorId={errorId}
      label={label}
      short={row === "short"}
    >
      {input}
    </FieldRow>
  ) : (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {input}
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <FieldError className="whitespace-pre-line" errors={[error]} id={errorId} />
    </Field>
  );
}

export function TextAreaField({ label, onValueChange, description, error, ...control }: TextFieldProps) {
  const id = React.useId();
  const errorId = `${id}-error`;

  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Textarea
        {...control}
        aria-describedby={error ? errorId : undefined}
        id={id}
        invalid={Boolean(error)}
        onChange={(event) => onValueChange(event.target.value)}
        spellCheck={false}
      />
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <FieldError className="whitespace-pre-line" errors={[error]} id={errorId} />
    </Field>
  );
}

type NumberFieldProps = Pick<TextFieldProps, "description" | "label" | "error" | "name" | "onBlur" | "ref"> &
  RowProps & {
    value: number;
    /** `NaN` while the text is not a number. */
    onValueChange(value: number): void;
  };

/** Keeps the typed text, so "2." can become "2.5" instead of being rewritten to "2" on the way. */
export function NumberField({ value, onValueChange, ...props }: NumberFieldProps) {
  const [draft, setDraft] = React.useState({ text: String(value), value });
  /** A value changed from outside (a reset, another template) replaces the text. */
  if (!Object.is(draft.value, value)) setDraft({ text: String(value), value });

  function change(text: string): void {
    const parsed = text.trim() === "" ? Number.NaN : Number(text.replace(",", "."));
    setDraft({ text, value: parsed });
    onValueChange(parsed);
  }

  return <TextField {...props} onValueChange={change} value={draft.text} />;
}
