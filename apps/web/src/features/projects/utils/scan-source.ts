import type { ScanSource } from "@szumworks/shared/schemas/project";

/** Where the scan read a value, as `file:line`. A value that was edited since has no source. */
export function sourceOf(
  sources: ReadonlyArray<ScanSource>,
  field: ScanSource["field"],
  module: string | null,
  value: string
): string | null {
  const found = sources.find(
    (source) => source.field === field && source.module === module && source.value === value.trim()
  );
  return found ? `${found.file}:${found.line}` : null;
}
