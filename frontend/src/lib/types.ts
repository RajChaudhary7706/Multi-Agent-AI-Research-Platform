// Mirrors the events in backend/src/research/events.py.

export type Source = { id: number; title: string; url: string };

export type Report = {
  report: string;
  verified: boolean;
  issues: string[];
  sources: Source[];
  drafts: number;
};

export type ResearchEvent =
  | { type: "agent_start"; agent: string; draft: number }
  | { type: "agent_done"; agent: string; duration_ms: number; detail: string }
  | ({ type: "report" } & Report)
  | { type: "error"; message: string };

export type Step = {
  agent: string;
  draft: number;
  done: boolean;
  durationMs?: number;
  detail?: string;
};
