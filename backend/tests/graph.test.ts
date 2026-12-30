import { expect, test } from "vitest";

import type { ResearchEvent } from "../src/events.js";
import { buildGraph, streamResearch } from "../src/graph.js";
import { FakeLLM, fakeSearcher, j, settings, sources } from "./fakes.js";

const SUMMARY = j({ relevant: true, key_points: ["X does a thing"] });
const GOOD_DRAFT = "Summary of X [1]. More detail [2].";
const PASS = j({ passed: true, issues: [] });

async function run(llm: FakeLLM, found = sources) {
  const events: ResearchEvent[] = [];
  const graph = buildGraph(llm, fakeSearcher(found), settings);
  for await (const e of streamResearch(graph, "topic X", settings.maxRevisions)) events.push(e);
  return events;
}

async function report(llm: FakeLLM) {
  const last = (await run(llm)).at(-1)!;
  if (last.type !== "report") throw new Error(`expected a report, got ${j(last)}`);
  return last;
}

async function failure(llm: FakeLLM, found = sources) {
  const last = (await run(llm, found)).at(-1)!;
  if (last.type !== "error") throw new Error(`expected an error, got ${j(last)}`);
  return last.message;
}

test("happy path", async () => {
  const llm = new FakeLLM({ summarize: [SUMMARY], write: [GOOD_DRAFT], verify: [PASS] });
  const events = await run(llm);
  const last = events.at(-1)!;
  expect(last).toMatchObject({ type: "report", verified: true, drafts: 1 });
  expect(j(last)).toContain("## Sources");
  expect(j(last)).toContain("https://a.example");
  const agents = events.flatMap((e) => (e.type === "agent_start" ? [e.agent] : []));
  expect(agents).toEqual(["search", "summarize", "write", "verify"]);
});

test("a failed verification triggers a rewrite", async () => {
  const llm = new FakeLLM({
    summarize: [SUMMARY],
    write: ["Bad claim [1].", GOOD_DRAFT],
    verify: [j({ passed: false, issues: ["Bad claim unsupported"] }), PASS],
  });
  expect(await report(llm)).toMatchObject({ verified: true, drafts: 2 });
  const rewrite = llm.calls.filter((c) => c.fn === "write")[1]!;
  expect(rewrite.user).toContain("Bad claim unsupported");
});

test("gives up after max revisions", async () => {
  const llm = new FakeLLM({
    summarize: [SUMMARY],
    write: [GOOD_DRAFT],
    verify: [j({ passed: false, issues: ["still wrong"] })],
  });
  const rep = await report(llm);
  expect(rep).toMatchObject({ verified: false, drafts: settings.maxRevisions + 1 });
  expect(rep.issues).toContain("still wrong");
});

test("an invalid citation is caught without the LLM", async () => {
  const llm = new FakeLLM({
    summarize: [SUMMARY],
    write: ["Claim [9].", GOOD_DRAFT],
    verify: [PASS], // LLM is fooled, code check is not
  });
  expect(await report(llm)).toMatchObject({ drafts: 2, verified: true });
});

test("no sources ends with an error", async () => {
  const llm = new FakeLLM({});
  expect(await failure(llm, [])).toContain("No sources");
  expect(llm.calls).toEqual([]);
});

test("irrelevant sources end with an error", async () => {
  const llm = new FakeLLM({ summarize: [j({ relevant: false, key_points: [] })] });
  expect(await failure(llm)).toContain("relevant");
});

test("malformed LLM JSON is retried", async () => {
  const llm = new FakeLLM({
    summarize: ["not json", SUMMARY],
    write: [GOOD_DRAFT],
    verify: [PASS],
  });
  expect((await report(llm)).type).toBe("report");
});
