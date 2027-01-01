import {
  Avatar,
  AvatarFallback,
  Button,
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
  Switch,
  toast
} from "@szum-tech/design-system";
import type { Check } from "@szumworks/shared";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { setGuard } from "~/api/checks.ts";
import { queries, queryClient, unwrap } from "~/api/queries.ts";
import { checkState } from "~/features/schedule/labels.ts";
import { ui } from "~/i18n/index.ts";

type GuardCardProps = {
  projectId: string;
  checks: Array<Check>;
};

/** The first built-in member: a fixed set of checks, no model. */
export function GuardCard({ projectId, checks }: GuardCardProps) {
  const enabled = checks.some((check) => check.enabled);
  const text = ui().team.guard;
  const schedule = ui().schedule;

  const toggle = useMutation({
    mutationFn: (value: boolean) => unwrap(setGuard(projectId, value)),
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queries.checks().queryKey })
  });

  return (
    <Card>
      <CardHeader className="flex items-center gap-3">
        <Avatar size="lg">
          <AvatarFallback>SP</AvatarFallback>
        </Avatar>
        <div className="flex flex-col">
          <CardTitle>{text.title}</CardTitle>
          <span className="text-mute">{text.hint}</span>
        </div>
        <CardAction className="ml-auto">
          <Switch aria-label={text.enabled} checked={enabled} onCheckedChange={(value) => toggle.mutate(value)} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <ul className="flex flex-col gap-1">
          {checks.map((check) => (
            <li className="text-body-sm" key={check.kind}>
              {schedule.checks[check.kind]}:{" "}
              <span className="text-muted-foreground">{check.enabled ? checkState(check).label : schedule.off}</span>
            </li>
          ))}
        </ul>
        <Button asChild className="text-primary-text self-start px-0" variant="link">
          <Link to="/harmonogram">{schedule.title}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
