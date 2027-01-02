import { FieldError, Select, SelectContent, SelectItem } from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import * as React from "react";
import { type Control, type FieldPathByValue, type FieldValues, useController, useWatch } from "react-hook-form";

import { FormSwitchField } from "./form-fields";

type IntervalRowProps<T extends FieldValues, Output> = {
  control: Control<T, unknown, Output>;
  enabledName: FieldPathByValue<T, boolean>;
  intervalName: FieldPathByValue<T, number>;
  label: string;
  intervalLabel: string;
  intervals: Array<{ label: string; value: number }>;
  /** Why the row was not saved. */
  error?: { message?: string | undefined } | undefined;
  /** More choices, after the interval. */
  children?: React.ReactNode;
};

/** A list item with what is repeated: whether it is on and how often. The interval of what is off cannot be changed. */
export function IntervalRow<T extends FieldValues, Output>({
  control,
  enabledName,
  intervalName,
  label,
  intervalLabel,
  intervals,
  error,
  children
}: IntervalRowProps<T, Output>) {
  const id = React.useId();
  const enabled = useWatch({ control, name: enabledName });
  const { onChange, value } = useController({ control, name: intervalName }).field;

  return (
    <li
      className={cn(
        "border-border grid grid-cols-2 items-center gap-x-4 gap-y-3 border-b py-3 sm:py-2",
        children ? "sm:grid-cols-[minmax(0,1fr)_10rem_13rem]" : "sm:grid-cols-[minmax(0,1fr)_10rem]"
      )}
    >
      <FormSwitchField
        className="max-sm:col-span-2"
        control={control}
        errorId={error ? id : undefined}
        label={label}
        name={enabledName}
      />
      <Select
        aria-label={intervalLabel}
        className="w-full"
        disabled={!enabled}
        onValueChange={(next) => onChange(Number(next))}
        value={String(value)}
      >
        <SelectContent>
          {intervals.map((interval) => (
            <SelectItem key={interval.value} value={String(interval.value)}>
              {interval.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {children}
      <FieldError className="col-span-full" errors={[error]} id={id} />
    </li>
  );
}
