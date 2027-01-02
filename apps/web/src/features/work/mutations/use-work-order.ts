import { toast } from "@szum-tech/design-system";
import type { WorkItem } from "@szumworks/shared/schemas/work";
import { useMutation } from "@tanstack/react-query";
import * as React from "react";
import { queryClient, unwrap } from "~/lib/query-client";
import { workQueryOptions } from "../api/query-options";
import { saveWorkOrder } from "../api/work";
import { moveWork, orderKeys, unpinWork } from "../utils/work-order";

const MUTATION_KEY = ["work", "order"];

/** What the table of work needs to change the order of the queue. */
export type WorkOrder = {
  /** In the order to show. */
  work: Array<WorkItem>;
  onDragStart(): void;
  /** Also of a drag given up. A move follows it. */
  onDragEnd(): void;
  /** The places count only the work that can be moved. */
  onMove(from: number, to: number): void;
  onUnpin(key: string): void;
  onRestore(): void;
};

/**
 * Holds the list still while the user drags a row and until a change is saved, whatever comes from the server meanwhile.
 * Letting go shows what the server says, so a refused change needs nothing more to be undone.
 */
export function useWorkOrder(fresh: Array<WorkItem>): WorkOrder {
  const [held, setHeld] = React.useState<Array<WorkItem> | null>(null);
  const isDragging = React.useRef(false);
  const work = held ?? fresh;

  const save = useMutation({
    mutationFn: (keys: Array<string>) => unwrap(saveWorkOrder(keys)),
    mutationKey: MUTATION_KEY,
    onError: (error) => toast.error(error.message),
    onSettled() {
      /** Not when one more change waits for its turn. */
      const isLast = queryClient.isMutating({ mutationKey: MUTATION_KEY }) === 1;
      if (isLast && !isDragging.current) setHeld(null);
    },
    async onSuccess(saved) {
      const { queryKey } = workQueryOptions();
      /** A list asked for before the change would bring the old order back. */
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, saved);
    },
    /** One after another, so the last change is the one that stays. */
    scope: { id: "work-order" }
  });

  function change(next: Array<WorkItem>) {
    setHeld(next);
    save.mutate(orderKeys(next));
  }

  return {
    onDragEnd() {
      isDragging.current = false;
      if (queryClient.isMutating({ mutationKey: MUTATION_KEY }) === 0) setHeld(null);
    },
    onDragStart() {
      isDragging.current = true;
      setHeld(work);
    },
    onMove: (from, to) => change(moveWork(work, from, to)),
    onRestore: () => change(unpinWork(work)),
    onUnpin: (key) => change(unpinWork(work, key)),
    work
  };
}
