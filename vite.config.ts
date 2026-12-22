import album from "./src/game/text/album.json";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import { campusAssets } from "./server/campus-assets";
import { motionAssets } from "./server/motion-assets";
import { stageGateway } from "./server/stage-gateway";

export default defineConfig(({ command, mode }) => {
  const gateway = () => stageGateway(loadEnv(mode, process.cwd(), "UMAMUSUME_AGENT_"));
  return {
    base: "./",
    // Long campus simulations share CPU with map validation on CI.
    test: { testTimeout: 15_000 },
    // Conversations need short labels even after a reload. Keep all scene
    // transcripts and translations in the lazy storybook chunk.
    define: {
      __BOND_INDEX__: JSON.stringify(Object.fromEntries(Object.entries(album).map(([id, chapter]) =>
        [id, [chapter.title, ...chapter.newYear.routes.map((r) => r.zh)]],
      ))),
    },
    publicDir: command === "serve" ? "content" : false,
    // A bulk import can outpace Vite's publicDir watcher. If the public
    // index misses an atlas, let the dev server serve it from disk directly.
    resolve: {
      alias: [
        { find: /^\/characters\/([a-z0-9-]+)\/atlas\.png$/, replacement: "/content/characters/$1/atlas.png" },
      ],
    },
    envPrefix: [],
    plugins: [
      campusAssets(),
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
  };
});
