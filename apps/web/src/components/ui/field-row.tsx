import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldTitle } from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import type * as React from "react";

type FieldRowProps = {
  label: string;
  description?: string | undefined;
  error?: { message?: string | undefined } | undefined;
  errorId?: string;
  /** For a value of a few characters: the control is narrow and stays beside the texts at any width. */
  short?: boolean;
  /** The control, on the right; in a narrow group it goes under the texts. */
  children: React.ReactNode;
} & (
  | { controlId: string; labelId?: never }
  /** For a control that a `label` cannot name: it points at this id with `aria-labelledby`. */
  | { controlId?: never; labelId: string }
);

/** One setting: its name and description on the left, its control on the right. Put it in a `FieldGroup`. */
export function FieldRow({
  label,
  description,
  error,
  errorId,
  children,
  controlId,
  labelId,
  short = false
}: FieldRowProps) {
  return (
    <Field
      className={cn(
        "justify-between gap-4 py-4",
        !description && "@md/field-group:items-center!",
        short && "items-center!"
      )}
      data-invalid={Boolean(error)}
      orientation={short ? "horizontal" : "responsive"}
    >
      <FieldContent>
        {controlId ? (
          <FieldLabel htmlFor={controlId}>{label}</FieldLabel>
        ) : (
          <FieldTitle id={labelId}>{label}</FieldTitle>
        )}
        {description ? <FieldDescription>{description}</FieldDescription> : null}
        <FieldError className="whitespace-pre-line" errors={[error]} id={errorId} />
      </FieldContent>
      <div className={cn("flex shrink-0", short ? "w-24" : "@md/field-group:min-w-56! @md/field-group:justify-end")}>
        {children}
      </div>
    </Field>
  );
}
