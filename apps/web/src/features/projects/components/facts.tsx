import type * as React from "react";

type FactsProps = {
  rows: Array<{ label: string; value: React.ReactNode }>;
};

/** Names and their values, one under another. */
export function Facts({ rows }: FactsProps) {
  return (
    <dl className="flex flex-col">
      {rows.map(({ label, value }) => (
        <div
          className="border-border grid gap-x-6 py-3 not-first:border-t first:pt-0 last:pb-0 sm:grid-cols-[11rem_minmax(0,1fr)]"
          key={label}
        >
          <dt className="text-mute">{label}</dt>
          <dd className="text-body-sm min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
