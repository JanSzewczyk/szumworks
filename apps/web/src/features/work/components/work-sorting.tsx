import { Sortable } from "@szum-tech/design-system";
import * as React from "react";
import { useTranslation } from "react-i18next";

import type { WorkEntry } from "./work-row";

/** What to do when the user drags a row. The places count only the rows that can be moved. */
export type Sorting = {
  onDragStart(): void;
  /** Also of a drag given up. A move follows it. */
  onDragEnd(): void;
  onMove(from: number, to: number): void;
};

type SortableProps = React.ComponentProps<typeof Sortable<WorkEntry>>;
type Announcements = NonNullable<NonNullable<SortableProps["accessibility"]>["announcements"]>;
type Row = Parameters<Announcements["onDragStart"]>[0]["active"];

/** From 1, the way people count. */
function positionOf(row: Pick<Row, "data">): number {
  return (row.data.current?.sortable?.index ?? 0) + 1;
}

/** What a screen reader says during a drag, in the language of the app. */
function useAnnouncements(entries: Array<WorkEntry>): Announcements {
  const { t } = useTranslation("work");
  const said = React.useRef(0);

  function words(row: Row, position: number) {
    const entry = entries.find(({ key }) => key === row.id);
    return { position, total: entries.length, work: entry ? `${entry.title}, ${entry.projectName}` : "" };
  }

  return {
    onDragCancel: ({ active }) => t("moving.cancelled", words(active, positionOf(active))),
    onDragEnd: ({ active, over }) => t("moving.dropped", words(active, positionOf(over ?? active))),
    onDragOver({ active, over }) {
      const position = positionOf(over ?? active);
      /** The first one comes with the start and would talk over it. */
      if (position === said.current) return;
      said.current = position;
      return t("moving.moved", words(active, position));
    },
    onDragStart({ active }) {
      said.current = positionOf(active);
      return t("moving.grabbed", words(active, said.current));
    }
  };
}

type WorkSortingProps = Sorting & {
  /** The rows that can be moved. */
  entries: Array<WorkEntry>;
  children: React.ReactNode;
};

/** Lets the user drag the rows of the queue. */
export function WorkSorting({ entries, onDragStart, onDragEnd, onMove, children }: WorkSortingProps) {
  const { t } = useTranslation("work");
  const announcements = useAnnouncements(entries);

  /** A table that goes away under a drag hears nothing of its end. */
  const giveUp = React.useEffectEvent(onDragEnd);
  React.useEffect(() => () => giveUp(), []);

  return (
    <Sortable
      accessibility={{ announcements, screenReaderInstructions: { draggable: t("moving.instructions") } }}
      getItemLabel={(entry) => entry.title}
      getItemValue={(entry) => entry.key}
      onDragCancel={onDragEnd}
      onDragEnd={onDragEnd}
      onDragStart={onDragStart}
      onMove={({ activeIndex, overIndex }) => onMove(activeIndex, overIndex)}
      /* `onMove` replaces it. */
      onValueChange={() => undefined}
      value={entries}
    >
      {children}
    </Sortable>
  );
}
