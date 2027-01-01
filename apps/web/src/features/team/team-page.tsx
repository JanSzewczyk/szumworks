import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@szum-tech/design-system";
import { UsersIcon } from "lucide-react";

export function TeamPage() {
  return (
    <>
      <h1 className="text-heading-h1">Zespół</h1>
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <UsersIcon />
          </EmptyMedia>
          <EmptyTitle>Brak zespołów</EmptyTitle>
          <EmptyDescription>Zespół składa się dla projektu, więc najpierw potrzebny jest projekt.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </>
  );
}
