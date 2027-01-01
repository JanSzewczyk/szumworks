import { Avatar, AvatarFallback, Badge, Card, CardContent, CardHeader, CardTitle } from "@szum-tech/design-system";
import { BaseKind, type Member } from "@szumworks/shared/team";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { initials } from "./labels";

type MemberStateProps = {
  member: Member;
};

/** Working and waiting arrive with the runs of stage 3. */
export function MemberState({ member }: MemberStateProps) {
  const { t } = useTranslation("team");

  return (
    <span className="flex flex-wrap gap-2">
      <Badge variant={member.enabled ? "success" : "secondary"}>{member.enabled ? t("idle") : t("off")}</Badge>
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
};

export function MemberCard({ member, scope }: MemberCardProps) {
  const { t } = useTranslation("team");
  const { name, role, base } = member.settings;

  return (
    <Link
      className="rounded focus-visible:outline-2"
      params={{ memberId: member.id, projectId: member.projectId }}
      to="/team/$projectId/$memberId"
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
          <MemberState member={member} />
        </CardContent>
      </Card>
    </Link>
  );
}
