import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// base "./": assets load from the app's own origin (Tauri's protocol);
// fogu desktop build embeds build.outDir ("dist").
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "./",
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  build: { outDir: "dist", chunkSizeWarningLimit: 2000 },
  clearScreen: false,
});
