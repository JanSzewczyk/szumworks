import { fileURLToPath } from "node:url";

import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";

/** What the app and the story tests both build with. Server settings stay in `vite.config.ts`. */
export function sharedConfig() {
  return {
    plugins: [react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss()],
    resolve: {
      alias: { "~": fileURLToPath(new URL("./src", import.meta.url)) }
    }
  };
}
