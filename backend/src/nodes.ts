import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { z } from "zod";

import type { Settings } from "./config.js";
import type { ResearchEvent } from "./events.js";
import type { BaseLLM } from "./llm.js";
import * as prompts from "./prompts.js";
import { type SourceSummary, type State, type Update, Verification } from "./state.js";
import type { Searcher } from "./tools.js";

const SummaryOut = z.object({
  relevant: z.boolean(),
  key_points: z.array(z.string()).default([]),
});

/** Wrap a node so it emits agent_start / agent_done events with timing. */
function agent(
  name: string,
  describe: (update: Update) => string,
  fn: (state: State) => Promise<Update>,
) {
  return async (state: State, config: LangGraphRunnableConfig): Promise<Update> => {
    const emit = (event: ResearchEvent) => config.writer?.(event);
    emit({ type: "agent_start", agent: name, draft: state.draftCount });
    const t0 = performance.now();
    const update = await fn(state);
    emit({
      type: "agent_done",
      agent: name,
      duration_ms: Math.floor(performance.now() - t0),
      detail: describe(update),
    });
    return update;
  };
}

export function buildNodes(llm: BaseLLM, searcher: Searcher, settings: Settings) {
  const search = agent(
    "search",
    (u) => `${(u.sources as unknown[] | undefined)?.length ?? 0} sources`,
    async (state) => {
      const sources = await searcher.search(state.topic, settings.maxSources);
      if (sources.length === 0) return { error: "No sources found for this topic." };
      return { sources };
    },
  );

  const summarize = agent(
    "summarize",
    (u) => `${(u.summaries as unknown[] | undefined)?.length ?? 0} summaries`,
    async (state) => {
      const results = await Promise.all(
        state.sources.map(async (source): Promise<SourceSummary | null> => {
          const text = source.content.slice(0, settings.maxSourceChars);
          const out = await llm.completeJson(
            {
              fn: "summarize",
              system: prompts.SUMMARIZE_SYSTEM,
              user: `Topic: ${state.topic}\n\n<source>\n${text}\n</source>`,
            },
            SummaryOut,
          );
          if (!out.relevant || out.key_points.length === 0) return null;
          return { sourceId: source.id, keyPoints: out.key_points };
        }),
      );
      const summaries = results.filter((r) => r !== null);
      if (summaries.length === 0) return { error: "None of the retrieved sources were relevant." };
      return { summaries };
    },
  );

  const write = agent(
    "write",
    (u) => `draft #${u.draftCount}`,
    async (state) => {
      let user = `Topic: ${state.topic}\n\nKey points by source:\n${formatSummaries(state)}`;
      if (state.verification && !state.verification.passed) {
        const issues = state.verification.issues.map((i) => `- ${i}`).join("\n");
        user +=
          "\n\nYour previous draft was rejected by the fact-checker.\n" +
          `Previous draft:\n${state.draft}\n\nFix these issues:\n${issues}`;
      }
      const draft = await llm.complete({ fn: "write", system: prompts.WRITE_SYSTEM, user });
      return { draft: draft.trim(), draftCount: state.draftCount + 1 };
    },
  );

  const verify = agent(
    "verify",
    (u) => ((u.verification as Verification).passed ? "passed" : "issues found"),
    async (state) => {
      // Deterministic check first: every [n] must reference a real source.
      const validIds = new Set(state.sources.map((s) => s.id));
      const cited = new Set([...state.draft.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])));
      const issues = [...cited]
        .filter((n) => !validIds.has(n))
        .sort((a, b) => a - b)
        .map((n) => `Citation [${n}] does not match any source.`);
      if (cited.size === 0) issues.push("The report contains no citations.");

      const out = await llm.completeJson(
        {
          fn: "verify",
          system: prompts.VERIFY_SYSTEM,
          user: `Key points:\n${formatSummaries(state)}\n\nDraft report:\n${state.draft}`,
        },
        Verification,
      );
      issues.push(...out.issues);
      return { verification: { passed: out.passed && issues.length === 0, issues } };
    },
  );

  const finalize = async (state: State): Promise<Update> => {
    const lines = state.sources.map((s) => `[${s.id}] [${s.title}](${s.url})`);
    return {
      report: `${state.draft}\n\n## Sources\n${lines.join("\n")}`,
      verified: Boolean(state.verification?.passed),
    };
  };

  return { search, summarize, write, verify, finalize };
}

export function routeAfterVerify(state: State): "revise" | "finalize" {
  if (state.verification?.passed) return "finalize";
  return state.draftCount <= state.maxRevisions ? "revise" : "finalize";
}

export const routeOnError = (state: State): "continue" | "end" =>
  state.error ? "end" : "continue";

function formatSummaries(state: State): string {
  const byId = new Map(state.sources.map((s) => [s.id, s]));
  return state.summaries
    .map((sm) => {
      const points = sm.keyPoints.map((p) => `  - ${p}`).join("\n");
      return `[${sm.sourceId}] ${byId.get(sm.sourceId)!.title}\n${points}`;
    })
    .join("\n\n");
}
