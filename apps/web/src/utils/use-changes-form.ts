import * as React from "react";
import {
  type DefaultValues,
  type FieldPath,
  type FieldValues,
  type Resolver,
  useForm,
  useFormState
} from "react-hook-form";

import type { SaveResult } from "./save-each";

type ChangesFormOptions<T extends FieldValues, S extends { key: string }> = {
  /** What the server has. Later changes of it do not touch what is chosen in the form. */
  values: T;
  resolver: Resolver<T, unknown, T>;
  /** What differs from what is saved, in the order to send it. */
  savesOf(saved: T, typed: T): Array<S>;
  /** What is saved after one of the requests succeeded. */
  withSave(saved: T, save: S): T;
  /** The field that gets focus when this was refused. */
  fieldOf(save: S): FieldPath<T>;
  /** Says of each change whether it was saved. */
  onSave(saves: Array<S>): Promise<Array<SaveResult<S>>>;
  /** Everything is saved. */
  onSaved(): void;
};

/**
 * A form that sends only what changed, in several requests. What was refused gets its error at `root.<key>`, and only
 * that is sent again.
 */
export function useChangesForm<T extends FieldValues, S extends { key: string }>({
  values,
  resolver,
  savesOf,
  withSave,
  fieldOf,
  onSave,
  onSaved
}: ChangesFormOptions<T, S>) {
  const { control, handleSubmit, setError, setFocus } = useForm<T, unknown, T>({
    defaultValues: values as DefaultValues<T>,
    resolver
  });
  const { errors, isSubmitting } = useFormState({ control });
  const saved = React.useRef(values);

  async function submit(typed: T): Promise<void> {
    const saves = savesOf(saved.current, typed);
    if (saves.length === 0) return onSaved();

    const results = await onSave(saves);
    for (const { error, save } of results) {
      if (error === null) saved.current = withSave(saved.current, save);
      else setError(`root.${save.key}`, { message: error });
    }
    const failed = results.find(({ error }) => error !== null)?.save;
    if (failed === undefined) return onSaved();
    setFocus(fieldOf(failed));
  }

  return {
    control,
    errors: errors.root,
    onSubmit: (event: React.FormEvent) => void handleSubmit(submit)(event),
    saving: isSubmitting
  };
}
