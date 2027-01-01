import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle
} from "@szum-tech/design-system";
import type { Check, Project, Task } from "@szumworks/shared";
import { Link } from "@tanstack/react-router";
import { InfoIcon } from "lucide-react";

import { useRefresh } from "~/hooks/use-refresh.ts";

import { attention } from "./attention.ts";

const REFRESH_MS = 30_000;

type DashboardPageProps = {
  projects: Array<Project>;
  tasks: Array<Task>;
  checks: Array<Check>;
};

export function DashboardPage({ projects, tasks, checks }: DashboardPageProps) {
  useRefresh(REFRESH_MS);
  const waiting = attention(projects, tasks, checks);
  const guarded = checks.some((check) => check.enabled);

  return (
    <>
      <h1 className="text-heading-h1">Pulpit</h1>
      {projects.length > 0 && !guarded ? (
        <Alert>
          <InfoIcon />
          <AlertTitle>Strażnik jest wyłączony we wszystkich projektach</AlertTitle>
          <AlertDescription>
            <Link to="/zespol">Włącz go w zakładce Zespół</Link>, żeby problemy zgłaszały się same.
          </AlertDescription>
        </Alert>
      ) : null}
      {waiting.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{projects.length === 0 ? "Brak projektów" : "Nic na Ciebie nie czeka"}</EmptyTitle>
            <EmptyDescription>
              {projects.length === 0 ? (
                <Link to="/projekty/nowy">Dodaj pierwszy projekt</Link>
              ) : (
                "Tu pojawią się projekty, które wymagają uwagi."
              )}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {waiting.map(({ project, reasons }) => (
            <Card key={project.id}>
              <CardHeader>
                <CardTitle>
                  <Link params={{ projectId: project.id }} to="/projekty/$projectId">
                    {project.name}
                  </Link>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-2">
                  {reasons.map((reason) => (
                    <li className="flex flex-wrap items-center gap-2" key={reason.key}>
                      {reason.urgent ? <Badge variant="error">Pilne</Badge> : null}
                      {reason.taskId ? (
                        <Button
                          asChild
                          className="text-primary-text h-auto px-0 text-left whitespace-normal"
                          variant="link"
                        >
                          <Link search={{ task: reason.taskId }} to="/zadania">
                            {reason.text}
                          </Link>
                        </Button>
                      ) : (
                        <span className="text-body-sm">{reason.text}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
