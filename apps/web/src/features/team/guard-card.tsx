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
import { Link, useRouter } from "@tanstack/react-router";

import { setGuard } from "~/api/checks.ts";
import { CHECK_LABELS, checkState } from "~/features/schedule/labels.ts";

type GuardCardProps = {
  projectId: string;
  checks: Array<Check>;
};

/** The first built-in member: a fixed set of checks, no model. */
export function GuardCard({ projectId, checks }: GuardCardProps) {
  const router = useRouter();
  const enabled = checks.some((check) => check.enabled);

  async function toggle(value: boolean): Promise<void> {
    const [error] = await setGuard(projectId, value);
    if (error) toast.error(error.message);
    await router.invalidate();
  }

  return (
    <Card>
      <CardHeader className="flex items-center gap-3">
        <Avatar size="lg">
          <AvatarFallback>SP</AvatarFallback>
        </Avatar>
        <div className="flex flex-col">
          <CardTitle>Strażnik projektu</CardTitle>
          <span className="text-mute">Wbudowany, bez modelu. Zgłasza problemy jako zadania.</span>
        </div>
        <CardAction className="ml-auto">
          <Switch aria-label="Strażnik włączony" checked={enabled} onCheckedChange={(value) => void toggle(value)} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <ul className="flex flex-col gap-1">
          {checks.map((check) => (
            <li className="text-body-sm" key={check.kind}>
              {CHECK_LABELS[check.kind]}:{" "}
              <span className="text-muted-foreground">{check.enabled ? checkState(check).label : "wyłączona"}</span>
            </li>
          ))}
        </ul>
        <Button asChild className="text-primary-text self-start px-0" variant="link">
          <Link to="/harmonogram">Harmonogram</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
