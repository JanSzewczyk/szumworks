import { Alert, AlertDescription, AlertTitle } from "@szum-tech/design-system";
import { CircleAlertIcon } from "lucide-react";

type SaveErrorProps = {
  title: string;
  /** Nothing is rendered without one. */
  messages: Array<string | undefined>;
};

export function SaveError({ title, messages }: SaveErrorProps) {
  const shown = messages.flatMap((message) => (message ? message.split("\n") : []));

  return shown.length > 0 ? (
    <Alert variant="destructive">
      <CircleAlertIcon />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <ul>
          {shown.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  ) : null;
}
