import { loadSettings } from "../src/config.js";
import { BaseLLM, type Prompt } from "../src/llm.js";
import type { Source } from "../src/state.js";
import type { Searcher } from "../src/tools.js";

/** Returns queued responses per function name; records calls. */
export class FakeLLM extends BaseLLM {
  calls: Prompt[] = [];
  private script: Record<string, string[]>;

  constructor(script: Record<string, string[]>) {
    super();
    this.script = Object.fromEntries(Object.entries(script).map(([k, v]) => [k, [...v]]));
  }

  async complete(prompt: Prompt): Promise<string> {
    this.calls.push(prompt);
    const queue = this.script[prompt.fn]!;
    return queue.length > 1 ? queue.shift()! : queue[0]!;
  }
}

export const fakeSearcher = (sources: Source[]): Searcher => ({
  search: async (_query, maxResults) => sources.slice(0, maxResults),
});

export const j = (value: object) => JSON.stringify(value);

export const sources: Source[] = [
  { id: 1, url: "https://a.example", title: "A", content: "Fact one about X." },
  { id: 2, url: "https://b.example", title: "B", content: "Fact two about X." },
];

export const settings = loadSettings({ MAX_REVISIONS: "2", MAX_SOURCES: "5" });
