// LLM abstraction.
//
// Every call names the *function* (summarize / write / verify). For now that is
// just a label. With the gateway it becomes the model alias, so the gateway can
// route, fall back (OpenAI → Groq) and track metrics per agent.
import OpenAI from "openai";
import { z } from "zod";

export class LLMError extends Error {
  override name = "LLMError";
}

export type Prompt = { fn: string; system: string; user: string; jsonMode?: boolean };

export abstract class BaseLLM {
  abstract complete(prompt: Prompt): Promise<string>;

  async completeJson<T extends z.ZodType>(
    { fn, system, user }: Prompt,
    schema: T,
    retries = 1,
  ): Promise<z.infer<T>> {
    const hint = JSON.stringify(z.toJSONSchema(schema, { io: "input" }));
    const fullSystem = `${system}\n\nRespond with ONLY a JSON object that matches this JSON schema:\n${hint}`;
    let prompt = user;
    let lastError = "";
    for (let attempt = 0; attempt <= retries; attempt++) {
      const raw = await this.complete({ fn, system: fullSystem, user: prompt, jsonMode: true });
      try {
        return schema.parse(JSON.parse(raw));
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
        console.warn(`Invalid JSON from ${fn}: ${lastError}`);
        prompt = `${user}\n\nYour previous reply was invalid (${lastError}). Return valid JSON only.`;
      }
    }
    throw new LLMError(`${fn}: could not get valid JSON: ${lastError}`);
  }
}

export class OpenAILLM extends BaseLLM {
  private client: OpenAI;

  constructor(apiKey: string, private model: string, baseURL?: string) {
    super();
    this.client = new OpenAI({ apiKey, baseURL });
  }

  async complete({ system, user, jsonMode }: Prompt): Promise<string> {
    const res = await this.client.chat.completions.create({
      model: this.model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      ...(jsonMode ? { response_format: { type: "json_object" as const } } : {}),
    });
    return res.choices[0]?.message.content ?? "";
  }
}
