import type { ResearchEvent } from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

// EventSource only supports GET, so read the POST response stream by hand.
export async function* streamResearch(
  topic: string,
  signal: AbortSignal,
): AsyncGenerator<ResearchEvent> {
  const res = await fetch(`${API_URL}/research`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic }),
    signal,
  });
  if (!res.ok || !res.body) throw new Error(`The API returned ${res.status}.`);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    const messages = buffer.split("\n\n");
    buffer = messages.pop() ?? ""; // keep the unfinished message
    for (const message of messages) {
      const data = message.split("\n").find((line) => line.startsWith("data: "));
      if (data) yield JSON.parse(data.slice(6)) as ResearchEvent;
    }
  }
}
