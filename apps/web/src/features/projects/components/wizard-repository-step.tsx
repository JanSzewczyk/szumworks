import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  Skeleton,
  Spinner
} from "@szum-tech/design-system";
import { formatDay } from "@szumworks/shared/i18n/language";
import type { ProjectsFolder } from "@szumworks/shared/schemas/folder";
import {
  ArrowLeftIcon,
  CheckIcon,
  CircleAlertIcon,
  FolderGit2Icon,
  FolderIcon,
  FolderSearchIcon,
  SearchIcon
} from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { TextField } from "~/components/ui/text-fields";
import { folderName, repositoryQuery } from "../utils/repository-query";
import { FolderPickerDialog } from "./folder-picker-dialog";
import { FolderRow } from "./folder-row";
import { RepositoryBrowser } from "./repository-browser";

export type ProjectsFolderState = {
  data: ProjectsFolder | undefined;
  error: string | null;
};

type RepositoryStepProps = {
  folder: ProjectsFolderState;
  query: string;
  onQueryChange(query: string): void;
  target: string;
  onTargetChange(target: string): void;
  /** The repository being read, while it is. */
  scanning: string | null;
  onChooseFolder(path: string): Promise<unknown>;
  searchRef: React.Ref<HTMLInputElement>;
};

const CHECK = <CheckIcon aria-hidden="true" className="text-primary-text size-4" />;

/** A choice that is not in the list: an address to clone or a path typed by hand. */
function Choice({ icon, title, hint }: { icon: React.ReactNode; title: string; hint: string }) {
  return (
    <div className="bg-accent flex items-center gap-3 rounded px-3 py-2.5">
      {icon}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-body-default font-medium break-all">{title}</span>
        <span className="text-mute">{hint}</span>
      </div>
      {CHECK}
    </div>
  );
}

/** Which repository: one from the projects folder, one found by browsing, a typed path or a GitHub address. */
export function RepositoryStep({
  folder,
  query,
  onQueryChange,
  target,
  onTargetChange,
  scanning,
  onChooseFolder,
  searchRef
}: RepositoryStepProps) {
  const { t } = useTranslation("projects");
  const [browsing, setBrowsing] = React.useState(false);
  const [choosing, setChoosing] = React.useState(false);
  const chooser = React.useRef<HTMLButtonElement>(null);
  const parsed = repositoryQuery(query);
  const main = folder.data?.missing ? null : (folder.data?.folder ?? null);

  if (scanning !== null) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Spinner aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle role="status">{t("add.scanningTitle", { name: folderName(scanning) })}</EmptyTitle>
          <EmptyDescription>{t("add.scanningHint")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const repositories = folder.data?.repositories ?? [];
  const text = parsed.kind === "name" ? parsed.text.toLowerCase() : "";
  const shown = repositories.filter((entry) => entry.name.toLowerCase().includes(text));
  const typedPath =
    parsed.kind === "path" && !repositories.some((entry) => entry.label === query || entry.path === query)
      ? parsed.path
      : null;

  function list(): React.ReactNode {
    if (browsing) {
      return (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-mute">{t("folders.repositoryHint")}</p>
            <Button
              onClick={() => setBrowsing(false)}
              size="sm"
              startIcon={<ArrowLeftIcon />}
              type="button"
              variant="ghost"
            >
              {t("add.backToList")}
            </Button>
          </div>
          <RepositoryBrowser
            initialPath={main?.path ?? "~"}
            onSelect={(chosen) => onQueryChange(chosen.label)}
            query={query}
          />
        </>
      );
    }
    if (folder.error) {
      return (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{t("add.listFailed")}</AlertTitle>
          <AlertDescription>{folder.error}</AlertDescription>
        </Alert>
      );
    }
    if (!folder.data) return <Skeleton className="h-48 w-full" />;
    if (!main) {
      const gone = folder.data.folder;
      return (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderIcon />
            </EmptyMedia>
            <EmptyTitle className="wrap-anywhere">
              {gone ? t("add.goneTitle", { folder: gone.label }) : t("add.noFolderTitle")}
            </EmptyTitle>
            <EmptyDescription>{t("add.noFolderHint")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={() => setChoosing(true)} ref={chooser} type="button" variant="outline">
              {t("mainFolder.choose")}
            </Button>
          </EmptyContent>
        </Empty>
      );
    }

    const count = repositories.length;
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-mute min-w-0 wrap-anywhere" role="status">
            {text
              ? t("add.matches", { count, folder: main.label, matches: shown.length })
              : t("add.count", { count, folder: main.label })}
          </p>
          <Button
            onClick={() => setBrowsing(true)}
            size="sm"
            startIcon={<FolderSearchIcon />}
            type="button"
            variant="ghost"
          >
            {t("folders.browse")}
          </Button>
        </div>
        {shown.length > 0 ? (
          <ul className="flex flex-col">
            {shown.map((entry) => {
              const chosen = entry.label === query || entry.path === query;
              return (
                <li key={entry.path}>
                  <FolderRow
                    aria-pressed={chosen}
                    className={chosen ? "bg-accent" : undefined}
                    detail={entry.changedAt ? formatDay(entry.changedAt) : null}
                    icon={<FolderGit2Icon />}
                    mark={chosen ? CHECK : null}
                    name={entry.name}
                    onClick={() => onQueryChange(entry.label)}
                  />
                </li>
              );
            })}
          </ul>
        ) : null}
      </>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <InputGroup>
        <InputGroupInput
          aria-label={t("add.search")}
          autoComplete="off"
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={main ? t("add.searchPlaceholder") : t("add.searchPlaceholderNoFolder")}
          ref={searchRef}
          spellCheck={false}
          value={query}
        />
        <InputGroupAddon>
          <SearchIcon aria-hidden="true" />
        </InputGroupAddon>
      </InputGroup>

      {parsed.kind === "github" ? (
        <>
          <Choice
            hint={t("add.cloneChoice")}
            icon={<FolderGit2Icon aria-hidden="true" className="size-4 shrink-0" />}
            title={parsed.slug}
          />
          <TextField
            description={main ? t("add.targetHint") : t("add.targetHintNoFolder")}
            label={t("add.target")}
            onValueChange={onTargetChange}
            placeholder={t("add.targetPlaceholder")}
            value={target}
          />
        </>
      ) : (
        <>
          {typedPath === null || browsing ? null : (
            <Choice
              hint={t("add.pathChoice")}
              icon={<FolderIcon aria-hidden="true" className="size-4 shrink-0" />}
              title={typedPath}
            />
          )}
          {list()}
        </>
      )}

      <FolderPickerDialog
        description={t("mainFolder.dialogHint")}
        mode="folder"
        onChoose={({ path }) => onChooseFolder(path)}
        onOpenChange={setChoosing}
        open={choosing}
        returnFocusRef={chooser}
        start="~"
        title={t("mainFolder.title")}
      />
    </div>
  );
}
