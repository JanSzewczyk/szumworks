import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  FileTree,
  FileTreeFile,
  FileTreeFolder
} from "@szum-tech/design-system";
import type { RunDetails, RunDocument } from "@szumworks/shared/schemas/run";
import { RunStepKind } from "@szumworks/shared/types/flow";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { type BlockView, documentBlocks, inlineViews } from "../utils/document-view";

const ORDER = ["spec.md", "plan.md", "tasks.md", "review.md"];
const RESEARCH = "research";

type InlineProps = {
  text: string;
};

function Inline({ text }: InlineProps) {
  return inlineViews(text).map((part) => {
    if (part.kind === "code") {
      return (
        <code className="text-code" key={part.id}>
          {part.text}
        </code>
      );
    }
    return part.kind === "bold" ? (
      <strong key={part.id}>{part.text}</strong>
    ) : (
      <React.Fragment key={part.id}>{part.text}</React.Fragment>
    );
  });
}

type BlockProps = {
  block: BlockView;
};

function Block({ block }: BlockProps) {
  const { t } = useTranslation("runs");

  switch (block.kind) {
    case "heading":
      if (block.level === 1) return <h2 className="text-heading-h2">{block.text}</h2>;
      return block.level === 2 ? (
        <h3 className="text-heading-h3 mt-4">{block.text}</h3>
      ) : (
        <h4 className="text-heading-h4 mt-2">{block.text}</h4>
      );
    case "list":
      return (
        <ul className="text-body-default flex list-disc flex-col gap-2 pl-5">
          {block.items.map((item) => (
            <li key={item.id}>
              <Inline text={item.text} />
              {item.isMet ? <span className="text-mute"> ({t("documents.met")})</span> : null}
            </li>
          ))}
        </ul>
      );
    case "code":
      return <pre className="text-code bg-muted overflow-x-auto rounded p-3">{block.text}</pre>;
    default:
      return (
        <p className="text-body-default whitespace-pre-line">
          <Inline text={block.text} />
        </p>
      );
  }
}

/** The one the run waits for, or the last one it has made. */
function startDocument({ documents, steps }: Pick<RunDetails, "documents" | "steps">): RunDocument | undefined {
  const wanted = steps.at(-1)?.kind === RunStepKind.SPEC_APPROVAL ? "spec.md" : "plan.md";
  return documents.find((item) => item.name === wanted) ?? documents.find((item) => item.name === "spec.md");
}

type DocumentsTabProps = {
  details: Pick<RunDetails, "documents" | "steps">;
};

/** The documents of a feature as they are now. */
export function DocumentsTab({ details }: DocumentsTabProps) {
  const { t } = useTranslation("runs");
  const [selected, setSelected] = React.useState<string>();
  const { documents } = details;
  const shown = documents.find((item) => item.name === selected) ?? startDocument(details) ?? documents[0];

  if (!shown) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{t("documents.none")}</EmptyTitle>
          <EmptyDescription>{t("documents.noneHint")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  const own = ORDER.filter((name) => documents.some((item) => item.name === name));
  const research = documents.filter((item) => item.name.startsWith(`${RESEARCH}/`)).map((item) => item.name);
  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <FileTree
        className="shrink-0 lg:w-72"
        defaultExpanded={new Set([RESEARCH])}
        onSelect={setSelected}
        selectedPath={shown.name}
      >
        {own.map((name) => (
          <FileTreeFile key={name} name={name} path={name} />
        ))}
        {research.length > 0 ? (
          <FileTreeFolder name={RESEARCH} path={RESEARCH}>
            {research.toSorted().map((name) => (
              <FileTreeFile key={name} name={name.slice(RESEARCH.length + 1)} path={name} />
            ))}
          </FileTreeFolder>
        ) : null}
      </FileTree>
      <article className="flex max-w-prose min-w-0 flex-1 flex-col gap-3 wrap-anywhere">
        {documentBlocks(shown.content).map((block) => (
          <Block block={block} key={block.id} />
        ))}
      </article>
    </div>
  );
}
