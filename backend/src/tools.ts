import { tavily } from "@tavily/core";

import type { Source } from "./state.js";

export interface Searcher {
  search(query: string, maxResults: number): Promise<Source[]>;
}

export class TavilySearcher implements Searcher {
  private client;

  constructor(apiKey: string) {
    this.client = tavily({ apiKey });
  }

  async search(query: string, maxResults: number): Promise<Source[]> {
    const res = await this.client.search(query, { maxResults, searchDepth: "basic" });
    const seen = new Set<string>();
    const sources: Source[] = [];
    for (const r of res.results) {
      if (!r.url || seen.has(r.url) || !r.content) continue;
      seen.add(r.url);
      sources.push({ id: sources.length + 1, url: r.url, title: r.title || r.url, content: r.content });
    }
    return sources;
  }
}
