import { Avatar, AvatarFallback, Badge, Card, CardContent, CardHeader, CardTitle } from "@szum-tech/design-system";
import { BaseKind, type Member } from "@szumworks/shared";
import { Link } from "@tanstack/react-router";

import { BASE_KIND_LABELS, initials, ROLE_LABELS } from "./labels.ts";

type MemberStateProps = {
  member: Member;
};

/** Working and waiting arrive with the runs of stage 3. */
export function MemberState({ member }: MemberStateProps) {
  return (
    <span className="flex flex-wrap gap-2">
      <Badge variant={member.enabled ? "success" : "secondary"}>{member.enabled ? "Wolny" : "Wyłączony"}</Badge>
      {member.baseMissing ? <Badge variant="error">Brak podstawy</Badge> : null}
      {member.missingModules.length > 0 ? <Badge variant="warning">Brak modułu</Badge> : null}
      {member.isDefault ? <Badge variant="outline">Domyślny</Badge> : null}
    </span>
  );
}

type MemberCardProps = {
  member: Member;
  /** Module names the scope covers, or "Cały projekt". */
  scope: string;
};

export function MemberCard({ member, scope }: MemberCardProps) {
  const { name, role, base } = member.settings;

  return (
    <Link
      className="rounded focus-visible:outline-2"
      params={{ memberId: member.id, projectId: member.projectId }}
      to="/zespol/$projectId/$memberId"
    >
      <Card className="h-full">
        <CardHeader className="flex items-center gap-3">
          <Avatar size="lg">
            <AvatarFallback>{initials(name)}</AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <CardTitle>{name}</CardTitle>
            <span className="text-mute">{ROLE_LABELS[role]}</span>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <span className="text-small break-all">
            {base.kind === BaseKind.NONE ? BASE_KIND_LABELS[base.kind] : base.ref}
          </span>
          <span className="text-mute">{scope}</span>
          <MemberState member={member} />
        </CardContent>
      </Card>
    </Link>
  );
}
