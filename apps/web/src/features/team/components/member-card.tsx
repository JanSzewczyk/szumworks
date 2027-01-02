import { Avatar, AvatarFallback, Badge, Card, CardContent, CardHeader, CardTitle } from "@szum-tech/design-system";
import type { Member } from "@szumworks/shared/schemas/team";
import { BaseKind } from "@szumworks/shared/types/team";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { initials } from "../utils/initials";
import { MemberStatus } from "../utils/member-state";

const STATUS_VARIANTS = {
  [MemberStatus.FREE]: "success",
  [MemberStatus.OFF]: "secondary",
  [MemberStatus.WAITING_MEMBER]: "outline",
  [MemberStatus.WAITING_USER]: "warning",
  [MemberStatus.WORKING]: "primary"
} as const;

type MemberStateProps = {
  member: Member;
  status: MemberStatus;
};

export function MemberState({ member, status }: MemberStateProps) {
  const { t } = useTranslation("team");

  return (
    <span className="flex flex-wrap gap-2">
      <Badge variant={STATUS_VARIANTS[status]}>{t(status)}</Badge>
      {member.baseMissing ? <Badge variant="error">{t("noBase")}</Badge> : null}
      {member.missingModules.length > 0 ? <Badge variant="warning">{t("noModule")}</Badge> : null}
      {member.isDefault ? <Badge variant="outline">{t("default")}</Badge> : null}
    </span>
  );
}

type MemberCardProps = {
  member: Member;
  /** Module names the scope covers, or that it is the whole project. */
  scope: string;
  status: MemberStatus;
};

export function MemberCard({ member, scope, status }: MemberCardProps) {
  const { t } = useTranslation("team");
  const { name, role, base } = member.settings;

  return (
    <Link
      className="rounded focus-visible:outline-2"
      params={{ memberId: member.id, projectId: member.projectId }}
      to="/projects/$projectId/team/$memberId"
    >
      <Card className="h-full">
        <CardHeader className="flex items-center gap-3">
          <Avatar size="lg">
            <AvatarFallback>{initials(name)}</AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <CardTitle>{name}</CardTitle>
            <span className="text-mute">{t(`roles.${role}`)}</span>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <span className="text-small break-all">
            {base.kind === BaseKind.NONE ? t(`baseKinds.${base.kind}`) : base.ref}
          </span>
          <span className="text-mute">{scope}</span>
          <MemberState member={member} status={status} />
        </CardContent>
      </Card>
    </Link>
  );
}
