import { fileURLToPath } from "node:url";

import babel from "@rolldown/plugin-babel";
import { DEFAULT_SERVER_PORT, DEV_WEB_PORT } from "@szumworks/shared/api";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const serverPort = Number(process.env.SZUMWORKS_PORT || DEFAULT_SERVER_PORT);

export default defineConfig({
  plugins: [react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss()],
  resolve: {
    alias: { "~": fileURLToPath(new URL("./src", import.meta.url)) }
  },
  server: {
    cors: false,
    headers: { "Content-Security-Policy": "frame-ancestors 'none'", "X-Frame-Options": "DENY" },
    host: "127.0.0.1",
    port: DEV_WEB_PORT,
    proxy: {
      /** Host and Origin stay as the browser sent them, so the server's guard sees them. */
      "/api": { changeOrigin: false, target: `http://127.0.0.1:${serverPort}` }
    },
    strictPort: true
  }
});
