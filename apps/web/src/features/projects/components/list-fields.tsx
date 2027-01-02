import { Button, FieldDescription, FieldError, FieldLegend, FieldSet, Input } from "@szum-tech/design-system";
import type { ProjectInput } from "@szumworks/shared/schemas/project";
import { PlusIcon, XIcon } from "lucide-react";
import type * as React from "react";
import { type Control, type FieldPath, useController } from "react-hook-form";
import { useTranslation } from "react-i18next";
import type { ProjectValues } from "../schemas/project-form-values";
import { SourceText } from "./source-text";

/** A row of inputs and, under it, where its value comes from. */
function Row({ source, children }: { source: string | null; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">{children}</div>
      <SourceText>{source}</SourceText>
    </div>
  );
}

type ListFieldProps = {
  control: Control<ProjectValues, unknown, ProjectInput>;
};

/** One input per line of a text value, so the form keeps the value as it was: lines of text. */
export function CommandsField({
  control,
  name,
  legend,
  description,
  inputLabel,
  sourceOf
}: ListFieldProps & {
  name: FieldPath<ProjectValues>;
  legend: string;
  description: string;
  inputLabel(number: number): string;
  /** `file:line` the scan read a command in. */
  sourceOf?(command: string): string | null;
}) {
  const { t } = useTranslation("projects");
  const { field, fieldState } = useController({ control, name });
  const rows = (field.value as string).split("\n");

  function write(next: Array<string>): void {
    field.onChange(next.join("\n"));
  }

  return (
    <FieldSet className="gap-2" data-invalid={Boolean(fieldState.error)}>
      <FieldLegend variant="label">{legend}</FieldLegend>
      {rows.map((command, index) => (
        <Row
          /* biome-ignore lint/suspicious/noArrayIndexKey: a line has no identity of its own, and the input keeps no state */
          key={index} // react-doctor-disable-line react-doctor/no-array-index-as-key
          source={sourceOf?.(command) ?? null}
        >
          <Input
            aria-label={inputLabel(index + 1)}
            className="font-code"
            invalid={Boolean(fieldState.error)}
            onBlur={field.onBlur}
            onChange={(event) => write(rows.with(index, event.target.value))}
            ref={index === 0 ? field.ref : undefined}
            spellCheck={false}
            value={command}
          />
          <Button
            aria-label={t("commands.remove", { number: index + 1 })}
            onClick={() => write(rows.filter((_, other) => other !== index))}
            size="icon-sm"
            variant="ghost"
          >
            <XIcon />
          </Button>
        </Row>
      ))}
      <Button
        className="self-start"
        onClick={() => write([...rows, ""])}
        size="sm"
        startIcon={<PlusIcon />}
        variant="ghost"
      >
        {t("commands.add")}
      </Button>
      <FieldDescription>{description}</FieldDescription>
      <FieldError className="whitespace-pre-line" errors={[fieldState.error]} />
    </FieldSet>
  );
}

type Variable = { name: string; value: string };

function toVariable(line: string): Variable {
  const at = line.indexOf("=");
  return at < 0 ? { name: line, value: "" } : { name: line.slice(0, at), value: line.slice(at + 1) };
}

function toLine({ name, value }: Variable): string {
  return value === "" ? name : `${name}=${value}`;
}

/** The same for `NAME=value` lines, with the name and the value apart. */
export function VariablesField({
  control,
  sourceOf
}: ListFieldProps & {
  /** `file:line` the scan read a name in. */
  sourceOf?(name: string): string | null;
}) {
  const { t } = useTranslation("projects");
  const { field, fieldState } = useController({ control, name: "env" });
  const rows = field.value.split("\n").map(toVariable);

  function write(next: Array<Variable>): void {
    field.onChange(next.map(toLine).join("\n"));
  }

  return (
    <FieldSet className="gap-2" data-invalid={Boolean(fieldState.error)}>
      <FieldLegend variant="label">{t("form.env")}</FieldLegend>
      {rows.map((variable, index) => (
        <Row
          /* biome-ignore lint/suspicious/noArrayIndexKey: a line has no identity of its own, and the inputs keep no state */
          key={index} // react-doctor-disable-line react-doctor/no-array-index-as-key
          source={sourceOf?.(variable.name) ?? null}
        >
          <Input
            aria-label={t("variables.name", { number: index + 1 })}
            className="font-code"
            invalid={Boolean(fieldState.error)}
            onBlur={field.onBlur}
            onChange={(event) => write(rows.with(index, { ...variable, name: event.target.value }))}
            placeholder={t("variables.namePlaceholder")}
            ref={index === 0 ? field.ref : undefined}
            spellCheck={false}
            value={variable.name}
          />
          <Input
            aria-label={t("variables.value", { number: index + 1 })}
            className="font-code"
            onBlur={field.onBlur}
            onChange={(event) => write(rows.with(index, { ...variable, value: event.target.value }))}
            placeholder={t("variables.valuePlaceholder")}
            spellCheck={false}
            value={variable.value}
          />
          <Button
            aria-label={t("variables.remove", { number: index + 1 })}
            onClick={() => write(rows.filter((_, other) => other !== index))}
            size="icon-sm"
            variant="ghost"
          >
            <XIcon />
          </Button>
        </Row>
      ))}
      <Button
        className="self-start"
        onClick={() => write([...rows, { name: "", value: "" }])}
        size="sm"
        startIcon={<PlusIcon />}
        variant="ghost"
      >
        {t("variables.add")}
      </Button>
      <FieldDescription>{t("form.envHint")}</FieldDescription>
      <FieldError className="whitespace-pre-line" errors={[fieldState.error]} />
    </FieldSet>
  );
}
