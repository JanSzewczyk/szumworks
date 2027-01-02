import type * as React from "react";
import { type Control, type FieldPath, type FieldValues, useController } from "react-hook-form";

import { NumberField, TextAreaField, TextField } from "./text-fields";

/** The shared fields, bound to a React Hook Form value and showing its error. */
type FormFieldProps<T extends FieldValues, Output> = {
  control: Control<T, unknown, Output>;
  name: FieldPath<T>;
  label: string;
  description?: string;
  placeholder?: string;
  /** Lays the field out as a `FieldRow`. */
  row?: boolean;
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
