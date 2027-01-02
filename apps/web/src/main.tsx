import "./app/fonts";
import "./app/styles.css";
import "./i18n/i18n";

import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { router } from "./app/router";
import { loadLanguage } from "./i18n/load";
import { queryClient } from "./lib/query-client";
import { startTheme } from "./lib/theme";

startTheme();

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

await loadLanguage();

createRoot(root).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </React.StrictMode>
);
