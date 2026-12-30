import { Annotation } from "@langchain/langgraph";
import { z } from "zod";

export type Source = { id: number; url: string; title: string; content: string };
export type SourceSummary = { sourceId: number; keyPoints: string[] };

export const Verification = z.object({
  passed: z.boolean(),
  issues: z.array(z.string()).default([]),
});
export type Verification = z.infer<typeof Verification>;

/** A field where the latest write wins, with a starting value. */
const field = <T>(initial: () => T) =>
  Annotation<T>({ reducer: (_, next) => next, default: initial });

/** Shared state passed between all nodes. Nodes return partial updates. */
export const ResearchState = Annotation.Root({
  topic: Annotation<string>,
  maxRevisions: field<number>(() => 2),
  sources: field<Source[]>(() => []),
  summaries: field<SourceSummary[]>(() => []),
  draft: field<string>(() => ""),
  draftCount: field<number>(() => 0),
  verification: field<Verification | null>(() => null),
  report: field<string | null>(() => null),
  verified: field<boolean>(() => false),
  error: field<string | null>(() => null),
});

export type State = typeof ResearchState.State;
export type Update = typeof ResearchState.Update;
