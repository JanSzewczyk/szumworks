/** The period as a number of days back from now; without it everything counts. */
export const STATISTICS_PERIODS = [30, 90, 365] as const;

/** A run the user stopped has no failure of its own. */
export const STOPPED_BY_USER = "stopped";
