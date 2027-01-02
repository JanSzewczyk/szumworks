import type * as React from "react";

type StatProps = {
  label: string;
  value: React.ReactNode;
  children?: React.ReactNode;
};

export function Stat({ label, value, children }: StatProps) {
  return (
    <div className="border-border flex flex-col gap-1 rounded border p-4">
      <dt className="text-small">{label}</dt>
      <dd className="text-heading-h3">{value}</dd>
      {children ? <dd className="mt-1 flex flex-col gap-2">{children}</dd> : null}
    </div>
  );
}

type StatsProps = {
  /** Four of `Stat`. */
  children: React.ReactNode;
};

/** The numbers at the top of an overview. */
export function Stats({ children }: StatsProps) {
  return <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">{children}</dl>;
}
