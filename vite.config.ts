import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { devBridge } from "./devbridge/plugin.ts";

// Tauri expects a fixed port and no screen clearing.
// The dev bridge lets the UI run in a normal browser during development by
// serving the same read-only game data the Rust core provides in the app.
export default defineConfig({
  plugins: [react(), devBridge()],
  clearScreen: false,
  server: { port: 1420, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? "0.1.0") },
  envPrefix: ["VITE_", "TAURI_ENV_"],
  build: { target: "es2022", sourcemap: true },
});
