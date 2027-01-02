import { MemberRole } from "@szumworks/shared/types/team";
import {
  CodeIcon,
  CompassIcon,
  FlaskConicalIcon,
  type LucideIcon,
  MonitorCheckIcon,
  ScanEyeIcon,
  SparklesIcon,
  TelescopeIcon
} from "lucide-react";

/** An agent has no icon of its own: it comes from what the agent does. */
export const ROLE_ICONS: Record<MemberRole, LucideIcon> = {
  [MemberRole.ARCHITECT]: CompassIcon,
  [MemberRole.DEVELOPER]: CodeIcon,
  [MemberRole.QA]: MonitorCheckIcon,
  [MemberRole.RESEARCHER]: TelescopeIcon,
  [MemberRole.REVIEWER]: ScanEyeIcon,
  [MemberRole.SPECIALIST]: SparklesIcon,
  [MemberRole.TESTER]: FlaskConicalIcon
};
