import { QueryClientProvider } from "@tanstack/react-query";
import type * as React from "react";

import { queryClient } from "../src/lib/query-client";

/** For a component that saves something by itself. A story never reaches the server. */
export function withQuery(Story: React.ComponentType) {
  return (
    <QueryClientProvider client={queryClient}>
      <Story />
    </QueryClientProvider>
  );
}
