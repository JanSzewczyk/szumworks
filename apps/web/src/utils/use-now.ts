import * as React from "react";

const SECOND_MS = 1000;
const MINUTE_MS = 60_000;

/**
 * The time, moving while it is on screen: by the second when something counts up, else by the minute. A `fixed` one is
 * for stories.
 */
export function useNow(counting: boolean, fixed?: Date): Date {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), counting ? SECOND_MS : MINUTE_MS);
    return () => clearInterval(timer);
  }, [counting]);
  return fixed ?? now;
}
