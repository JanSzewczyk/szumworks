import { Avatar, AvatarFallback } from "@szum-tech/design-system";
import type { LucideIcon } from "lucide-react";
import type * as React from "react";

type BuiltInHeaderProps = {
  icon: LucideIcon;
  title: string;
  hint: string;
  /** Sits on the other side: what is switched for the whole system. */
  children?: React.ReactNode;
};

/** The top of the page of a built-in agent, the foreman or the guard. */
export function BuiltInHeader({ icon: Icon, title, hint, children }: BuiltInHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-4">
        <Avatar aria-hidden="true" className="size-12">
          <AvatarFallback className="bg-primary text-primary-foreground">
            <Icon className="size-6" />
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-heading-h1">{title}</h1>
          <p className="text-mute">{hint}</p>
        </div>
      </div>
      {children}
    </div>
  );
}
