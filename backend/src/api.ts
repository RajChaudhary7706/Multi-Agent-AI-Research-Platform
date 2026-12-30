import { Hono } from "hono";
import { cors } from "hono/cors";
import { streamSSE } from "hono/streaming";
import { z } from "zod";

import type { Settings } from "./config.js";
import { type ResearchGraph, streamResearch } from "./graph.js";

const ResearchRequest = z.object({
  topic: z.string().min(3).max(300),
  session_id: z.string().nullish(), // used by STM in Phase 4
});

export function createApp(graph: ResearchGraph, settings: Settings) {
  const app = new Hono();
  app.use(cors({ origin: "http://localhost:3000" }));

  app.get("/health", (c) => c.json({ status: "ok" }));

  app.post("/research", async (c) => {
    const body = ResearchRequest.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ detail: body.error.issues }, 422);

    c.header("X-Accel-Buffering", "no");
    return streamSSE(c, async (stream) => {
      for await (const ev of streamResearch(graph, body.data.topic, settings.maxRevisions)) {
        await stream.writeSSE({ event: ev.type, data: JSON.stringify(ev) });
      }
    });
  });

  return app;
}
