import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Field,
  FieldGroup,
  FieldLabel,
  Switch
} from "@szum-tech/design-system";
import type { Profile, ProjectInput } from "@szumworks/shared";
import { CircleAlertIcon, PlusIcon } from "lucide-react";
import * as React from "react";

import { TextAreaField, TextField } from "~/components/text-fields.tsx";

import { ui } from "~/i18n/index.ts";

import { LineFields } from "./line-fields.tsx";
import { ModuleFields } from "./module-fields.tsx";
import { emptyModule, type ModuleValues, type ProjectValues, toInput, toValues } from "./project-form-values.ts";

type ProjectFormProps = {
  initial: ProjectInput;
  profiles: Array<Profile>;
  submitLabel: string;
  /** `outline` where the page already has a primary action. */
  submitVariant?: "default" | "outline";
  /** Returns the message to show when saving failed. */
  onSubmit(input: ProjectInput): Promise<string | null>;
};

export function ProjectForm({ initial, profiles, submitLabel, submitVariant = "default", onSubmit }: ProjectFormProps) {
  const [values, setValues] = React.useState(() => toValues(initial));
  const [errors, setErrors] = React.useState<Array<string>>([]);
  const [saving, setSaving] = React.useState(false);
  const enabledId = React.useId();
  const text = ui().projects.form;

  function change(changes: Partial<ProjectValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function changeModules(modules: Array<ModuleValues>): void {
    change({ modules });
  }

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    const result = toInput(values);
    if (result.errors) {
      setErrors(result.errors);
      return;
    }
    setErrors([]);
    setSaving(true);
    const message = await onSubmit(result.input);
    setSaving(false);
    if (message) setErrors([message]);
  }

  return (
    <form className="flex flex-col gap-6" noValidate onSubmit={(event) => void submit(event)}>
      <FieldGroup>
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label={ui().common.name} onValueChange={(name) => change({ name })} value={values.name} />
          <TextField label={ui().common.folder} onValueChange={(path) => change({ path })} value={values.path} />
          <TextField
            description={text.mainBranchHint}
            label={text.mainBranch}
            onValueChange={(mainBranch) => change({ mainBranch })}
            value={values.mainBranch}
          />
          <TextField
            description={text.prepareHint}
            label={text.prepare}
            onValueChange={(prepareCommand) => change({ prepareCommand })}
            value={values.prepareCommand}
          />
        </div>
        <TextAreaField
          description={text.gateHint}
          label={text.gate}
          onValueChange={(gateCommands) => change({ gateCommands })}
          value={values.gateCommands}
        />
        <TextAreaField
          description={text.envHint}
          label={text.env}
          onValueChange={(env) => change({ env })}
          value={values.env}
        />
      </FieldGroup>

      <section className="flex flex-col gap-4">
        <h2 className="text-heading-h3">{ui().common.modules}</h2>
        {values.modules.map((module) => (
          <ModuleFields
            key={module.key}
            module={module}
            onChange={(changed) =>
              changeModules(values.modules.map((item) => (item.key === changed.key ? changed : item)))
            }
            onRemove={
              values.modules.length > 1
                ? () => changeModules(values.modules.filter((item) => item.key !== module.key))
                : null
            }
            profiles={profiles}
          />
        ))}
        <Button
          className="self-start"
          onClick={() => changeModules([...values.modules, emptyModule(crypto.randomUUID())])}
          startIcon={<PlusIcon />}
          variant="outline"
        >
          {text.addModule}
        </Button>
      </section>

      <LineFields lines={values.lines} onChange={(lines) => change({ lines })} />

      <Field orientation="horizontal">
        <Switch checked={values.enabled} id={enabledId} onCheckedChange={(enabled) => change({ enabled })} />
        <FieldLabel htmlFor={enabledId}>{text.enabled}</FieldLabel>
      </Field>

      {errors.length > 0 ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{ui().common.notSaved}</AlertTitle>
          <AlertDescription>
            <ul>
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      <Button className="self-start" loading={saving} type="submit" variant={submitVariant}>
        {submitLabel}
      </Button>
    </form>
  );
}
