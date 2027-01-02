import { ShieldCheckIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { BuiltInHeader } from "~/components/ui/built-in-header";
import { useProjects } from "~/features/projects";
import { useWatchedChecks } from "~/features/schedule";
import { live, REFRESH_MS } from "~/lib/query-client";
import { useNow } from "~/utils/use-now";
import { GuardOverview } from "../components/guard-overview";

export function GuardPage() {
  const { t } = useTranslation("guard");
  const checks = useWatchedChecks();
  const projects = useProjects(live(REFRESH_MS));
  const now = useNow(false);

  return (
    <>
      <BuiltInHeader hint={t("hint")} icon={ShieldCheckIcon} title={t("title")} />
      <div className="flex flex-col gap-6">
        <GuardOverview checks={checks} now={now} projects={projects} />
      </div>
    </>
  );
}
