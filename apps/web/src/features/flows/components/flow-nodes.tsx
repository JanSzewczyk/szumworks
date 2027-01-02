import { Badge, Button, Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import { type FlowStep, type RunFlow, type RunStepKind, StepActor, StepGate } from "@szumworks/shared/types/flow";
import { isVerdictStep } from "@szumworks/shared/utils/flow";
import { Handle, type Node, type NodeProps, Position } from "@xyflow/react";
import { LockIcon, PlusIcon, RepeatIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { GraphItem } from "../utils/flow-graph";
import { wayBackText, whoText } from "../utils/step-text";
import { StepIcon } from "./step-icon";

/** `isLocked`: the step is edited and has to stay where it is. */
export type StepNode = Node<{ flow: RunFlow; isLocked: boolean; step: FlowStep }, "step">;
/** `middleX`: the middle of the steps, for a frame that is wider than they are. */
export type FrameNode = Node<{ frame: Extract<GraphItem, { type: "frame" }>["frame"]; middleX: number }, "frame">;
export type MarkNode = Node<{ flow: RunFlow; mark: Extract<GraphItem, { type: "mark" }>["mark"] }, "mark">;

/** `after`: the step a new one would follow. `isOpen`: the steps to choose from are shown next to the graph. */
export type PlaceNode = Node<{ after: RunStepKind; isOpen: boolean; onOpen(): void }, "place">;

/** The ends of the lines. They are points, so that a line reaches the edge of its node. */
function Handles({ middleX }: { middleX?: number }) {
  return Object.values(Position).flatMap((position) => {
    const isInMiddle = position === Position.Top || position === Position.Bottom;
    return (["source", "target"] as const).map((type) => (
      <Handle
        className="size-0 min-h-0 min-w-0 border-0"
        id={position}
        isConnectable={false}
        key={`${position}-${type}`}
        position={position}
        /* szum-ds-ignore no-inline-style -- the place comes from the layout */
        style={isInMiddle ? { left: middleX } : undefined}
        type={type}
      />
    ));
  });
}

export function StepCard({ data: { flow, isLocked, step }, selected }: NodeProps<StepNode>) {
  const { t } = useTranslation(["flows", "runs"]);
  const isUser = step.actor === StepActor.USER;
  const isRepeated = step.returnsTo === step.kind;
  /** What the lines and the lock show. */
  const shown = [
    wayBackText(step),
    step.endsUnchanged ? t("unchanged") : null,
    isLocked ? t("alwaysStays") : null
  ].filter((text) => text !== null);

  function summary(): string {
    if (step.gate === StepGate.USER) return t("waits");
    const gate = step.gate
      ? t(`gateShort.${step.gate}`)
      : isVerdictStep(flow, step.kind)
        ? t("gateShort.advice")
        : null;
    return [whoText(step), step.isParallel ? t("together") : null, gate].filter(Boolean).join(" · ");
  }

  return (
    <Item
      className={cn(
        "bg-card text-card-foreground hover:border-primary size-full flex-nowrap gap-3 px-3 py-0",
        isUser && "border-primary bg-primary/10",
        step.isParallel && "shadow-[4px_4px_0_-1px_var(--color-card),4px_4px_0_0_var(--color-border)]",
        selected && "border-primary ring-primary/40 ring-3"
      )}
      size="xs"
      variant="outline"
    >
      <Handles />
      <StepIcon
        className="group-has-data-[slot=item-description]/item:translate-y-0 group-has-data-[slot=item-description]/item:self-center"
        step={step}
      />
      <ItemContent className="min-w-0">
        <ItemTitle className="line-clamp-2 leading-tight">{t(`runs:steps.${step.kind}`)}</ItemTitle>
        <ItemDescription>{summary()}</ItemDescription>
        {shown.length > 0 ? <span className="sr-only">{shown.join(", ")}</span> : null}
      </ItemContent>
      {isRepeated || isLocked ? (
        <ItemActions className="flex-col">
          {isRepeated ? <RepeatIcon aria-hidden className="size-4" /> : null}
          {isLocked ? <LockIcon aria-hidden className="text-muted-foreground size-4" /> : null}
        </ItemActions>
      ) : null}
    </Item>
  );
}

export function Frame({ data: { frame, middleX } }: NodeProps<FrameNode>) {
  const { t } = useTranslation("flows");
  return (
    <div className="border-muted-foreground/60 bg-muted/40 size-full rounded border border-dashed px-5 py-2.5">
      <Handles middleX={middleX} />
      <p className="text-body-xs text-muted-foreground">{t(`frames.${frame}`)}</p>
    </div>
  );
}

export function Mark({ data: { flow, mark } }: NodeProps<MarkNode>) {
  const { t } = useTranslation("flows");
  const isMain = mark === "start" || mark === "end";

  function label(): string {
    switch (mark) {
      case "start":
        return flow === "task" || flow === "modules" || flow === "feature" ? t(`starts.${flow}`) : t("starts.routine");
      case "end":
        return t(`ends.${flow}`);
      case "stop":
        return t("stops");
      default:
        return t("unchanged");
    }
  }

  return (
    <div className={cn("flex size-full items-center", isMain && "justify-center")}>
      <Handles />
      <Badge
        className={cn(
          "bg-background border-muted-foreground/60 text-body-xs h-8 rounded-full px-6",
          mark === "stop" && "border-error text-error"
        )}
        variant="outline"
      >
        {label()}
      </Badge>
    </div>
  );
}

export function Place({ data: { after, isOpen, onOpen } }: NodeProps<PlaceNode>) {
  const { t } = useTranslation(["flows", "runs"]);
  return (
    <Button
      aria-expanded={isOpen}
      aria-label={t("addAfter", { step: t(`runs:steps.${after}`) })}
      className={cn(
        "border-primary bg-background text-primary-text dark:border-primary dark:bg-background pointer-events-auto scroll-my-18 rounded-full",
        "aria-expanded:bg-primary aria-expanded:text-primary-foreground dark:aria-expanded:bg-primary"
      )}
      onClick={onOpen}
      size="icon-sm"
      variant="outline"
    >
      <PlusIcon />
    </Button>
  );
}
