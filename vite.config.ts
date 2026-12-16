import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  publicDir: "content",
  envPrefix: [],
  server: { host: "127.0.0.1", port: 4173 },
  preview: { host: "127.0.0.1", port: 4174 },
  build: { chunkSizeWarningLimit: 1600 },
});
