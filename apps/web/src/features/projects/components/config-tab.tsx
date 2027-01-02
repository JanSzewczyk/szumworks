import { Button, Card, CardAction, CardContent, CardHeader, CardTitle } from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import { FolderState } from "@szumworks/shared/types/project";
import { Link } from "@tanstack/react-router";
import { EyeIcon, GitPullRequestIcon, PowerOffIcon } from "lucide-react";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { LINE_ORDER } from "../constants/lines";
import type { ProjectChange } from "../schemas/project-form-values";
import { type LineMode, lineLevel, lineMode } from "../utils/line-mode";
import { LinesDialog, ModulesDialog, RepositoryDialog } from "./edit-project-dialogs";
import { Facts } from "./facts";

function Code({ children }: { children: string }) {
  return <code className="text-code break-all">{children}</code>;
}

function Lines({ values }: { values: Array<string> }) {
  return (
    <span className="flex flex-col items-start gap-1">
      {values.map((value) => (
        <Code key={value}>{value}</Code>
      ))}
    </span>
  );
}

type RepositoryFactsProps = Pick<ConfigTabProps, "describedOnGitHub" | "project">;

function RepositoryFacts({ project, describedOnGitHub }: RepositoryFactsProps) {
  const { t } = useTranslation(["projects", "common"]);
  const none = <span className="text-muted-foreground">{t("config.none")}</span>;
  const variables = Object.entries(project.env).map(([name, value]) => `${name}=${value}`);

  function code(value: string): React.ReactNode {
    return value ? <Code>{value}</Code> : none;
  }

  return (
    <Facts
      rows={[
        { label: t("common:folder"), value: <Code>{project.pathLabel}</Code> },
        {
          label: t("form.description"),
          value: project.description ? (
            <span className="whitespace-pre-line">{project.description}</span>
          ) : describedOnGitHub ? (
            t("config.fromGitHub")
          ) : (
            none
          )
        },
        {
          label: t("form.mainBranch"),
          value: (
            <>
              <Code>{project.mainBranch}</Code>
              {project.remoteUrl ? <span className="text-muted-foreground"> {t("config.fromOrigin")}</span> : null}
            </>
          )
        },
        { label: t("config.prepare"), value: code(project.prepareCommand) },
        { label: t("config.start"), value: code(project.startCommand) },
        { label: t("config.startUrl"), value: code(project.startUrl) },
        { label: t("form.gate"), value: project.gateCommands.length ? <Lines values={project.gateCommands} /> : none },
        { label: t("form.env"), value: variables.length ? <Lines values={variables} /> : none }
      ]}
    />
  );
}

function Modules({ modules }: { modules: Project["modules"] }) {
  const { t } = useTranslation("projects");

  return (
    <ul className="flex flex-col">
      {modules.map((module) => {
        const place = module.path === "." ? t("gate.wholeRepository") : module.path;
        return (
          <li
            className="border-border grid gap-x-6 gap-y-2 py-3 not-first:border-t first:pt-0 last:pb-0 sm:grid-cols-2"
            key={module.path}
          >
            <div className="flex min-w-0 flex-col">
              <span className="text-body-default font-medium">{module.name}</span>
              <span className="text-mute break-words">{[module.technology, place].filter(Boolean).join(", ")}</span>
              {module.dependsOn.length ? (
                <span className="text-mute break-words">
                  {t("config.dependsOn", { modules: module.dependsOn.join(", ") })}
                </span>
              ) : null}
            </div>
            {module.gateCommands.length ? (
              <Lines values={module.gateCommands} />
            ) : (
              <span className="text-mute">{t("config.noCommands")}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const MODE_ICONS: Record<LineMode, React.ReactNode> = {
  "0": <EyeIcon aria-hidden="true" className="size-4" />,
  "1": <GitPullRequestIcon aria-hidden="true" className="text-primary-text size-4" />,
  off: <PowerOffIcon aria-hidden="true" className="text-muted-foreground size-4" />
};

function WorkLines({ lines }: { lines: Project["lines"] }) {
  const { t } = useTranslation(["projects", "tasks"]);

  return (
    <ul className="flex flex-col">
      {LINE_ORDER.map((kind) => {
        const mode = lineMode(lines[kind]);
        return (
          <li
            className="border-border flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3 not-first:border-t first:pt-0 last:pb-0"
            key={kind}
          >
            <div className="flex min-w-0 flex-1 basis-52 flex-col">
              <span className="text-body-default font-medium">{t(`tasks:lines.${kind}`)}</span>
              <span className="text-mute">{t(`lines.about.${kind}`)}</span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-body-sm flex items-center gap-2 font-medium">
                {MODE_ICONS[mode]}
                {t(`lines.modes.${mode}`)}
              </span>
              {mode === "off" ? <span className="text-mute">{t(`lines.whenOn.${lineLevel(lines[kind])}`)}</span> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

type ConfigTabProps = {
  project: Project;
  /** GitHub has a description, which the overview shows while the project has none of its own. */
  describedOnGitHub: boolean;
  /** The cards of what the factory may do by itself. Each reads and saves its own data. */
  autonomy: React.ReactNode;
  onSave(change: ProjectChange): Promise<unknown>;
  onRescan(opener: HTMLElement): void;
};

/** What the project is set to. The cards of the project itself are read-only, each with a dialog to change it. */
export function ConfigTab({ project, describedOnGitHub, autonomy, onSave, onRescan }: ConfigTabProps) {
  const { t } = useTranslation(["projects", "common"]);

  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("config.repository")}</CardTitle>
            <CardAction>
              <RepositoryDialog onSave={onSave} project={project} />
            </CardAction>
          </CardHeader>
          <CardContent>
            <RepositoryFacts describedOnGitHub={describedOnGitHub} project={project} />
          </CardContent>
        </Card>
        {autonomy}
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("common:modules")}</CardTitle>
            <CardAction className="flex gap-2">
              <Button
                disabled={project.folderState === FolderState.MISSING}
                onClick={(event) => onRescan(event.currentTarget)}
                size="sm"
                variant="ghost"
              >
                {t("page.rescan")}
              </Button>
              <ModulesDialog onSave={onSave} project={project} />
            </CardAction>
          </CardHeader>
          <CardContent>
            <Modules modules={project.modules} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("lines.title")}</CardTitle>
            <CardAction className="flex gap-2">
              <Button asChild size="sm" variant="ghost">
                <Link
                  aria-label={t("lines.switchIn", { name: project.name })}
                  search={{ project: project.id, tab: "config" }}
                  to="/team/foreman"
                >
                  {t("lines.switch")}
                </Link>
              </Button>
              <LinesDialog onSave={onSave} project={project} />
            </CardAction>
          </CardHeader>
          <CardContent>
            <WorkLines lines={project.lines} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
