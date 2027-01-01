import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  FileTree,
  FileTreeFile,
  FileTreeFolder,
  Skeleton
} from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import type { FileChange, Run } from "@szumworks/shared/schemas/run";
import { ChangeKind } from "@szumworks/shared/types/run";
import { useQuery } from "@tanstack/react-query";
import { CircleAlertIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { queries } from "~/api/queries";

import { fileTree, folderPaths, type PatchLine, patchLines, type TreeNode } from "../utils/diff-view";

const CHANGE_VARIANTS = {
  [ChangeKind.ADDED]: "success",
  [ChangeKind.DELETED]: "error",
  [ChangeKind.MODIFIED]: "secondary",
  [ChangeKind.RENAMED]: "secondary"
} as const;

const LINE_CLASSES = {
  added: "bg-success/10",
  context: "",
  hunk: "bg-muted text-muted-foreground",
  removed: "bg-error/10"
} as const;

type TreeNodesProps = {
  nodes: Array<TreeNode>;
};

function TreeNodes({ nodes }: TreeNodesProps) {
  return nodes.map((node) =>
    node.children ? (
      <FileTreeFolder key={node.path} name={node.name} path={node.path}>
        <TreeNodes nodes={node.children} />
      </FileTreeFolder>
    ) : (
      <FileTreeFile key={node.path} name={node.name} path={node.path}>
        <span className="text-small text-muted-foreground shrink-0 pr-2">
          +{node.change.additions} −{node.change.deletions}
        </span>
      </FileTreeFile>
    )
  );
}

type PatchRowProps = {
  line: PatchLine;
};

function PatchRow({ line }: PatchRowProps) {
  return (
    <div className={cn("flex", LINE_CLASSES[line.kind])}>
      <span className="text-muted-foreground w-9 shrink-0 px-1 text-right select-none sm:w-12 sm:px-2">
        {line.before}
      </span>
      <span className="text-muted-foreground w-9 shrink-0 px-1 text-right select-none sm:w-12 sm:px-2">
        {line.after}
      </span>
      <span className="pr-4 whitespace-pre">{line.text}</span>
    </div>
  );
}

type FileDiffProps = {
  file: FileChange;
};

function FileDiff({ file }: FileDiffProps) {
  const { t } = useTranslation("runs");

  return (
    <section className="flex min-w-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-heading-h4 wrap-anywhere">{file.path}</h2>
        <Badge variant={CHANGE_VARIANTS[file.change]}>{t(`changes.kinds.${file.change}`)}</Badge>
      </div>
      {file.patch === "" ? (
        <p className="text-mute">{t("changes.noPatch")}</p>
      ) : (
        <div
          aria-label={t("changes.diffOf", { path: file.path })}
          className="border-border max-h-svh overflow-auto rounded border"
          role="region"
          tabIndex={0}
        >
          <code className="text-body-xs block w-max min-w-full py-1 font-mono">
            {patchLines(file.patch).map((line) => (
              <PatchRow key={line.id} line={line} />
            ))}
          </code>
        </div>
      )}
    </section>
  );
}

type ChangesTabProps = {
  run: Run;
  /** Where the diff comes from; runs of trials have their own. */
  query?: typeof queries.runDiff;
};

/** What the run changed against the commit it started from. */
export function ChangesTab({ run, query = queries.runDiff }: ChangesTabProps) {
  const { t } = useTranslation(["runs", "app"]);
  const [selected, setSelected] = React.useState<string>();
  const { data: changes, error, refetch } = useQuery(query(run));

  if (error) {
    return (
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertTitle>{t("changes.failed")}</AlertTitle>
        <AlertDescription className="flex flex-col items-start gap-3">
          {error.message}
          <Button onClick={() => void refetch()} size="sm" variant="outline">
            {t("app:retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }
  if (!changes) return <Skeleton className="h-64 w-full" />;

  const tree = fileTree(changes);
  const file = changes.find((change) => change.path === selected) ?? changes[0];
  if (!file) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{t("changes.none")}</EmptyTitle>
          <EmptyDescription>{t("changes.noneHint")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <FileTree
        className="shrink-0 lg:w-72"
        defaultExpanded={new Set(folderPaths(tree))}
        key={run.headCommit}
        onSelect={setSelected}
        selectedPath={file.path}
      >
        <TreeNodes nodes={tree} />
      </FileTree>
      <FileDiff file={file} key={file.path} />
    </div>
  );
}
