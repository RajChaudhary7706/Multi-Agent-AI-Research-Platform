"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { streamResearch } from "@/lib/sse";
import type { Report, Step } from "@/lib/types";

export function useResearch() {
  const [steps, setSteps] = useState<Step[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const start = useCallback(async (topic: string) => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setSteps([]);
    setReport(null);
    setError(null);
    setRunning(true);

    try {
      let finished = false;
      for await (const event of streamResearch(topic, current.signal)) {
        if (event.type === "agent_start") {
          setSteps((s) => [...s, { agent: event.agent, draft: event.draft, done: false }]);
        } else if (event.type === "agent_done") {
          // Agents run one at a time, so this closes the open step.
          setSteps((s) =>
            s.map((step) =>
              step.agent === event.agent && !step.done
                ? { ...step, done: true, durationMs: event.duration_ms, detail: event.detail }
                : step,
            ),
          );
        } else if (event.type === "report") {
          finished = true;
          setReport(event);
        } else {
          finished = true;
          setError(event.message);
        }
      }
      if (!finished) setError("The connection closed before the report was ready.");
    } catch (e) {
      if (!current.signal.aborted) {
        setError(e instanceof Error ? e.message : "Could not reach the API.");
      }
    } finally {
      if (controller.current === current) setRunning(false);
    }
  }, []);

  return { steps, report, error, running, start };
}
