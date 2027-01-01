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
import type { Check } from "@szumworks/shared/schemas/check";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { queries, queryClient, unwrap } from "~/api/queries";
import { setGuard } from "~/features/schedule/api/checks";
import { checkState } from "~/features/schedule/utils/labels";

type GuardCardProps = {
  projectId: string;
  checks: Array<Check>;
};

/** The first built-in member: a fixed set of checks, no model. */
export function GuardCard({ projectId, checks }: GuardCardProps) {
  const { t } = useTranslation(["team", "schedule"]);
  const enabled = checks.some((check) => check.enabled);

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
          <CardTitle>{t("guard.title")}</CardTitle>
          <span className="text-mute">{t("guard.hint")}</span>
        </div>
        <CardAction className="ml-auto">
          <Switch aria-label={t("guard.enabled")} checked={enabled} onCheckedChange={(value) => toggle.mutate(value)} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <ul className="flex flex-col gap-1">
          {checks.map((check) => (
            <li className="text-body-sm" key={check.kind}>
              {t(`schedule:checks.${check.kind}`)}:{" "}
              <span className="text-muted-foreground">
                {check.enabled ? checkState(check).label : t("schedule:off")}
              </span>
            </li>
          ))}
        </ul>
        <Button asChild className="text-primary-text self-start px-0" variant="link">
          <Link to="/schedule">{t("schedule:title")}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
