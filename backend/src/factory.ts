import type { Settings } from "./config.js";
import { buildGraph } from "./graph.js";
import { OpenAILLM } from "./llm.js";
import { TavilySearcher } from "./tools.js";

export function buildDefaultGraph(s: Settings) {
  const llm = new OpenAILLM(s.openaiApiKey, s.llmModel, s.openaiBaseUrl);
  return buildGraph(llm, new TavilySearcher(s.tavilyApiKey), s);
}
