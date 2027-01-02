import { ItemMedia } from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import { type FlowStep, StepActor } from "@szumworks/shared/types/flow";
import { BotIcon, CogIcon, UserIcon, UsersIcon } from "lucide-react";

type StepIconProps = {
  step: FlowStep;
  className?: string;
};

/** Who does the step, at the start of its `Item`. */
export function StepIcon({ step: { actor, isParallel }, className }: StepIconProps) {
  const isUser = actor === StepActor.USER;

  function icon(): React.ReactNode {
    if (isUser) return <UserIcon />;
    if (actor === StepActor.ENGINE) return <CogIcon />;
    return isParallel ? <UsersIcon /> : <BotIcon />;
  }

  return (
    <ItemMedia
      className={cn(
        "bg-muted text-muted-foreground size-8 rounded",
        isUser && "bg-primary text-primary-foreground",
        className
      )}
      variant="icon"
    >
      {icon()}
    </ItemMedia>
  );
}
