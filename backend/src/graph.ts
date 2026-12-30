import { END, START, StateGraph } from "@langchain/langgraph";

import type { Settings } from "./config.js";
import type { ResearchEvent } from "./events.js";
import type { BaseLLM } from "./llm.js";
import { buildNodes, routeAfterVerify, routeOnError } from "./nodes.js";
import { ResearchState, type State } from "./state.js";
import type { Searcher } from "./tools.js";

export function buildGraph(llm: BaseLLM, searcher: Searcher, settings: Settings) {
  const n = buildNodes(llm, searcher, settings);
  return new StateGraph(ResearchState)
    .addNode("search", n.search)
    .addNode("summarize", n.summarize)
    .addNode("write", n.write)
    .addNode("verify", n.verify)
    .addNode("finalize", n.finalize)
    .addEdge(START, "search")
    .addConditionalEdges("search", routeOnError, { continue: "summarize", end: END })
    .addConditionalEdges("summarize", routeOnError, { continue: "write", end: END })
    .addEdge("write", "verify")
    .addConditionalEdges("verify", routeAfterVerify, { revise: "write", finalize: "finalize" })
    .addEdge("finalize", END)
    .compile();
}

export type ResearchGraph = ReturnType<typeof buildGraph>;

/** Yield typed events: agent_start / agent_done ... then report or error. */
export async function* streamResearch(
  graph: ResearchGraph,
  topic: string,
  maxRevisions = 2,
): AsyncGenerator<ResearchEvent> {
  let final: State | undefined;
  try {
    const stream = await graph.stream(
      { topic, maxRevisions },
      { streamMode: ["custom", "values"] },
    );
    for await (const [mode, chunk] of stream) {
      if (mode === "custom") yield chunk as ResearchEvent;
      else final = chunk as State;
    }
  } catch (e) {
    const message = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    yield { type: "error", message };
    return;
  }

  if (!final || final.error || final.report === null) {
    yield { type: "error", message: final?.error || "Pipeline failed." };
    return;
  }
  yield {
    type: "report",
    report: final.report,
    verified: final.verified,
    issues: final.verification?.issues ?? [],
    sources: final.sources.map(({ id, title, url }) => ({ id, title, url })),
    drafts: final.draftCount,
  };
}
