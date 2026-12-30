import { serve } from "@hono/node-server";

import { createApp } from "./api.js";
import { loadSettings } from "./config.js";
import { buildDefaultGraph } from "./factory.js";

const settings = loadSettings();
const app = createApp(buildDefaultGraph(settings), settings);
const server = serve({ fetch: app.fetch, port: 8000 }, () => console.log("API on port 8000"));

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close();
    process.exit(0);
  });
}
