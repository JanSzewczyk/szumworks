import type { CountedRun } from "@szumworks/shared/schemas/statistics";
import * as React from "react";

/** The runs the numbers of the page were made from, by id. */
export const RunsContext = React.createContext<Record<string, CountedRun>>({});
