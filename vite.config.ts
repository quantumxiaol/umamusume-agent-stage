import { defineConfig, loadEnv } from "vite";
import { motionAssets } from "./server/motion-assets";
import { stageGateway } from "./server/stage-gateway";

export default defineConfig(({ mode }) => {
  const gateway = () => stageGateway(loadEnv(mode, process.cwd(), "UMAMUSUME_AGENT_"));
  return {
    base: "./",
    publicDir: "content",
    envPrefix: [],
    plugins: [
      motionAssets(),
      {
        name: "tracen-local-stage",
        configureServer(server) {
          server.middlewares.use(gateway());
        },
        configurePreviewServer(server) {
          server.middlewares.use(gateway());
        },
      },
    ],
    server: { host: "127.0.0.1", port: 4173, cors: false },
    preview: { host: "127.0.0.1", port: 4174, cors: false },
    build: {
      chunkSizeWarningLimit: 1600,
      // Keep the engine cacheable across changes to the campus and sprite catalog.
      rolldownOptions: {
        output: { codeSplitting: { groups: [{ name: "phaser", test: /node_modules[\\/]phaser[\\/]/ }] } },
      },
    },
  };
});
