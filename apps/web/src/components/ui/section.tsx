import * as React from "react";

type SectionProps = {
  title: string;
  hint?: string;
  /** Sits beside the heading. */
  action?: React.ReactNode;
  children: React.ReactNode;
};

/** A part of a page under its own heading. */
export function Section({ title, hint, action, children }: SectionProps) {
  const id = React.useId();

  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-heading-h4" id={id}>
            {title}
          </h2>
          {hint ? <p className="text-mute">{hint}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
