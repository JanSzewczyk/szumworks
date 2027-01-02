import * as React from "react";

/** Only the last thing started counts: starting another one, stopping or leaving the page aborts it. */
export function useLastSignal(): { start(): AbortSignal; stop(): void } {
  const controller = React.useRef<AbortController | null>(null);

  function stop(): void {
    controller.current?.abort();
  }

  function start(): AbortSignal {
    stop();
    controller.current = new AbortController();
    return controller.current.signal;
  }

  React.useEffect(() => () => controller.current?.abort(), []);

  return { start, stop };
}
