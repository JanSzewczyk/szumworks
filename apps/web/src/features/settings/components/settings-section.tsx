import { FieldGroup } from "@szum-tech/design-system";
import * as React from "react";

type SettingsSectionProps = {
  title: string;
  hint?: string;
  children: React.ReactNode;
};

/** Settings under one heading, as rows with a line between them. */
export function SettingsSection({ title, hint, children }: SettingsSectionProps) {
  const id = React.useId();

  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-heading-h4" id={id}>
          {title}
        </h2>
        {hint ? <p className="text-mute">{hint}</p> : null}
      </div>
      <FieldGroup className="border-border divide-border gap-0 divide-y border-y">{children}</FieldGroup>
    </section>
  );
}
