import { Avatar, AvatarFallback } from "@szum-tech/design-system";
import type { LucideIcon } from "lucide-react";
import type * as React from "react";

type AgentHeaderProps = {
  icon: LucideIcon;
  /** The foreman and the guard stand out from the agents. */
  isBuiltIn?: boolean;
  title: string;
  hint: string;
  /** Sits on the other side: what can be done with the agent. */
  children?: React.ReactNode;
};

/** The top of the page of an agent, built-in or not. */
export function AgentHeader({ icon: Icon, isBuiltIn = false, title, hint, children }: AgentHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-4">
        <Avatar aria-hidden="true" className="size-12">
          <AvatarFallback className={isBuiltIn ? "bg-primary text-primary-foreground" : ""}>
            <Icon className="size-6" />
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-heading-h1 wrap-anywhere">{title}</h1>
          <p className="text-mute">{hint}</p>
        </div>
      </div>
      {children}
    </div>
  );
}
