import { z } from "zod";

const count = (fallback: number) => z.coerce.number().int().min(0).default(fallback);

const Env = z.object({
  OPENAI_API_KEY: z.string().default(""),
  OPENAI_BASE_URL: z.string().optional(),
  LLM_MODEL: z.string().default("gpt-6-luna"),
  TAVILY_API_KEY: z.string().default(""),
  MAX_SOURCES: count(5),
  MAX_REVISIONS: count(2),
  MAX_SOURCE_CHARS: count(6000),
});

export function loadSettings(env: Record<string, string | undefined> = process.env) {
  const e = Env.parse(env);
  return {
    openaiApiKey: e.OPENAI_API_KEY,
    openaiBaseUrl: e.OPENAI_BASE_URL || undefined,
    llmModel: e.LLM_MODEL,
    tavilyApiKey: e.TAVILY_API_KEY,
    maxSources: e.MAX_SOURCES,
    maxRevisions: e.MAX_REVISIONS,
    maxSourceChars: e.MAX_SOURCE_CHARS,
  };
}

export type Settings = ReturnType<typeof loadSettings>;
