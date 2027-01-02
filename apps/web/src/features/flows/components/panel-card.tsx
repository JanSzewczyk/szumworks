import {
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from "@szum-tech/design-system";
import { XIcon } from "lucide-react";
import type * as React from "react";
import { useTranslation } from "react-i18next";

type PanelCardProps = {
  title: string;
  description: string;
  onClose(): void;
  children: React.ReactNode;
};

/** What is opened on the graph, next to it. */
export function PanelCard({ title, description, onClose, children }: PanelCardProps) {
  const { t } = useTranslation("flows");

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
        <CardAction>
          <Button aria-label={t("close")} onClick={onClose} size="icon-sm" variant="ghost">
            <XIcon />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
