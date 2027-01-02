import { Button } from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import type * as React from "react";

type FolderRowProps = Omit<React.ComponentProps<typeof Button>, "children"> & {
  icon: React.ReactNode;
  name: string;
  /** What is said about the folder, on the right. */
  detail?: React.ReactNode;
  mark?: React.ReactNode;
};

/** A folder or repository to click, in the wizard and the folder browser. */
export function FolderRow({ icon, name, detail, mark, className, ...props }: FolderRowProps) {
  return (
    <Button
      className={cn("h-auto w-full justify-start gap-3 px-3 py-2.5 text-left", className)}
      type="button"
      variant="ghost"
      {...props}
    >
      {icon}
      {/* Beside each other they leave a long name no room on a phone. */}
      <span className="flex min-w-0 flex-1 flex-col whitespace-normal sm:flex-row sm:items-center sm:gap-3">
        <span className="min-w-0 flex-1 break-all">{name}</span>
        {detail ? <span className="text-mute shrink-0 font-normal">{detail}</span> : null}
      </span>
      <span className="flex size-4 shrink-0 items-center justify-center">{mark}</span>
    </Button>
  );
}
