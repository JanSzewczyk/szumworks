/** `file:line` a proposed value comes from; nothing when it has no source. */
export function SourceText({ children }: { children: string | null }) {
  return children ? <span className="font-code text-small text-muted-foreground break-all">{children}</span> : null;
}
