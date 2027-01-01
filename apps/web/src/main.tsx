import "./fonts.ts";
import "./styles.css";
import "./i18n/i18n.ts";

import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import * as React from "react";
import { createRoot } from "react-dom/client";

import { queryClient } from "./api/queries.ts";
import { loadLanguage } from "./i18n/load.ts";
import { router } from "./router.tsx";
import { startTheme } from "./theme.ts";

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
