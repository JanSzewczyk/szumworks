import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@szum-tech/design-system";
import type { WaitingTask } from "@szumworks/shared/schemas/factory";
import { HoldReason } from "@szumworks/shared/types/factory";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { PriorityIcon } from "~/features/tasks";

type ReadyListProps = {
  /** In the order the foreman takes them. */
  waiting: Array<WaitingTask>;
  projectNames: ReadonlyMap<string, string>;
};

/** Tasks the foreman has not started yet, each with the reason. */
export function ReadyList({ waiting, projectNames }: ReadyListProps) {
  const { t } = useTranslation(["dashboard", "runs"]);

  function why({ detail, reason }: WaitingTask): string {
    if (reason === null) return t("ready.next");
    return reason === HoldReason.REFUSED ? detail : t(`runs:holds.${reason}`);
  }

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-heading-h3">{t("ready.title")}</h2>
      <ItemGroup>
        {waiting.map((task) => (
          <Item key={task.taskId} role="listitem" variant="outline">
            <ItemMedia>
              <PriorityIcon priority={task.priority} />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>
                <Link className="text-primary-text wrap-anywhere" search={{ task: task.taskId }} to="/tasks">
                  {task.title}
                </Link>
              </ItemTitle>
              <ItemDescription className="line-clamp-none wrap-anywhere">
                {projectNames.get(task.projectId)}: {why(task)}
              </ItemDescription>
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
    </section>
  );
}
