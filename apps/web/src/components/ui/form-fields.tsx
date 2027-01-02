import { Field, FieldLabel, Switch } from "@szum-tech/design-system";
import * as React from "react";
import { type Control, type FieldPath, type FieldPathByValue, type FieldValues, useController } from "react-hook-form";

import { SelectField } from "./select-field";
import { NumberField, TextAreaField, TextField } from "./text-fields";

/** The shared fields, bound to a React Hook Form value and showing its error. */
type FormFieldProps<T extends FieldValues, Output> = {
  control: Control<T, unknown, Output>;
  name: FieldPath<T>;
  label: string;
  description?: string;
  placeholder?: string;
  /** Lays the field out as a `FieldRow`, a `short` one for a value of a few characters. */
  row?: boolean | "short";
};

function useTextControl<T extends FieldValues, Output>(control: Control<T, unknown, Output>, name: FieldPath<T>) {
  const { field, fieldState } = useController({ control, name });
  return {
    error: fieldState.error,
    name: field.name,
    onBlur: field.onBlur,
    onValueChange: field.onChange,
    ref: field.ref,
    /** A path does not tell the type of its value, so each field says which one it edits. */
    value: field.value as unknown
  };
}

export function FormTextField<T extends FieldValues, Output>({
  control,
  name,
  ...props
}: FormFieldProps<T, Output> & {
  /** See `TextField`. */
  addon?: React.ReactNode;
}) {
  const { value, ...bound } = useTextControl(control, name);
  return <TextField {...props} {...bound} value={value as string} />;
}

export function FormTextAreaField<T extends FieldValues, Output>({
  control,
  name,
  ...props
}: Omit<FormFieldProps<T, Output>, "row">) {
  const { value, ...bound } = useTextControl(control, name);
  return <TextAreaField {...props} {...bound} value={value as string} />;
}

export function FormNumberField<T extends FieldValues, Output>({
  control,
  name,
  ...props
}: Omit<FormFieldProps<T, Output>, "placeholder">) {
  const { value, ...bound } = useTextControl(control, name);
  return <NumberField {...props} {...bound} value={value as number} />;
}

export function FormSelectField<T extends FieldValues, Output>({
  control,
  name,
  onPicked,
  ...props
}: Omit<FormFieldProps<T, Output>, "placeholder" | "row"> & {
  options: React.ComponentProps<typeof SelectField>["options"];
  /** After the value has changed, for fields that depend on it. */
  onPicked?(value: string): void;
}) {
  const { error, onValueChange, ref, value } = useTextControl(control, name);

  return (
    <SelectField
      {...props}
      error={error}
      onValueChange={(next) => {
        onValueChange(next);
        onPicked?.(next);
      }}
      ref={ref}
      value={value as string}
    />
  );
}

type FormSwitchFieldProps<T extends FieldValues, Output> = {
  control: Control<T, unknown, Output>;
  name: FieldPathByValue<T, boolean>;
  label: string;
  className?: string;
  /** The element that says why the switch was not saved, when it was not. */
  errorId: string | undefined;
};

export function FormSwitchField<T extends FieldValues, Output>({
  control,
  name,
  label,
  className,
  errorId
}: FormSwitchFieldProps<T, Output>) {
  const id = React.useId();
  const { onChange, ref, value } = useController({ control, name }).field;
  const isInvalid = errorId !== undefined;

  return (
    <Field className={className} data-invalid={isInvalid} orientation="horizontal">
      <Switch
        aria-describedby={errorId}
        aria-invalid={isInvalid}
        checked={value as boolean}
        id={id}
        onCheckedChange={onChange}
        ref={ref}
      />
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
    </Field>
  );
}
