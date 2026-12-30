import { expect, test } from "vitest";

import { createApp } from "../src/api.js";
import { buildGraph } from "../src/graph.js";
import { FakeLLM, fakeSearcher, j, settings, sources } from "./fakes.js";

const llm = new FakeLLM({
  summarize: [j({ relevant: true, key_points: ["p"] })],
  write: ["Text [1]."],
  verify: [j({ passed: true, issues: [] })],
});
const app = createApp(buildGraph(llm, fakeSearcher(sources), settings), settings);

const post = (body: object) =>
  app.request("/research", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: j(body),
  });

test("streams server-sent events", async () => {
  const res = await post({ topic: "topic X" });
  expect(res.headers.get("content-type")).toMatch(/^text\/event-stream/);
  const events = (await res.text())
    .split("\n")
    .filter((line) => line.startsWith("data: "))
    .map((line) => JSON.parse(line.slice(6)));
  expect(events[0].type).toBe("agent_start");
  expect(events.at(-1).type).toBe("report");
});

test("rejects a short topic", async () => {
  expect((await post({ topic: "x" })).status).toBe(422);
});
