import { Button, Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@szum-tech/design-system";
import { Link } from "@tanstack/react-router";

import { ui } from "~/i18n/index.ts";

export function NoProjects() {
  const text = ui().team;

  return (
    <>
      <h1 className="text-heading-h1">{text.title}</h1>
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{text.firstProject}</EmptyTitle>
          <EmptyDescription>{text.firstProjectHint}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <Link to="/projekty/nowy">{ui().common.addProject}</Link>
          </Button>
        </EmptyContent>
      </Empty>
    </>
  );
}
