import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@szum-tech/design-system";
import { FolderGit2Icon } from "lucide-react";

export function ProjectsPage() {
  return (
    <>
      <h1 className="text-heading-h1">Projekty</h1>
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FolderGit2Icon />
          </EmptyMedia>
          <EmptyTitle>Brak projektów</EmptyTitle>
          <EmptyDescription>Dodawanie repozytoriów powstanie w następnym kroku etapu 1.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </>
  );
}
