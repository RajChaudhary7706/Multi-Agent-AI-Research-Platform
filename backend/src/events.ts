// Typed events streamed to the UI (and later: guardrail_block, cache_hit, ...).

export type ResearchEvent =
  | { type: "agent_start"; agent: string; draft: number }
  | { type: "agent_done"; agent: string; duration_ms: number; detail: string }
  | {
      type: "report";
      report: string;
      verified: boolean;
      issues: string[];
      sources: { id: number; title: string; url: string }[];
      drafts: number;
    }
  | { type: "error"; message: string };
