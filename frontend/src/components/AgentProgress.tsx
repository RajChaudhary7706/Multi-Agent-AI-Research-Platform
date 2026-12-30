import type { Step } from "@/lib/types";

const LABELS: Record<string, string> = {
  search: "Search",
  summarize: "Summarize",
  write: "Write",
  verify: "Verify",
};

// `running` is false once the run ends, so a step left open shows as stopped.
export function AgentProgress({ steps, running }: { steps: Step[]; running: boolean }) {
  return (
    <ol className="progress" aria-live="polite">
      {steps.map((step, i) => (
        <li key={i} className={step.done ? "done" : running ? "active" : "stopped"}>
          <strong>
            {LABELS[step.agent] ?? step.agent}
            {step.agent === "write" && step.draft > 0 && ` (draft ${step.draft + 1})`}
          </strong>
          <span>
            {step.done
              ? `${step.detail} · ${((step.durationMs ?? 0) / 1000).toFixed(1)} s`
              : running
                ? "working…"
                : "stopped"}
          </span>
        </li>
      ))}
    </ol>
  );
}
