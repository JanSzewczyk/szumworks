import { DEFAULT_SERVER_PORT, DEV_WEB_PORT } from "@szumworks/shared/constants/api";
import { defineConfig } from "vite";

import { sharedConfig } from "./vite.shared";

const serverPort = Number(process.env.SZUMWORKS_PORT || DEFAULT_SERVER_PORT);

export default defineConfig({
  ...sharedConfig(),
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
