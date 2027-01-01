import { Button, Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@szum-tech/design-system";
import { Link } from "@tanstack/react-router";

export function NoProjects() {
  return (
    <>
      <h1 className="text-heading-h1">Zespół</h1>
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>Najpierw dodaj projekt</EmptyTitle>
          <EmptyDescription>Zespół składa się dla projektu, na podstawie jego modułów.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <Link to="/projekty/nowy">Dodaj projekt</Link>
          </Button>
        </EmptyContent>
      </Empty>
    </>
  );
}
