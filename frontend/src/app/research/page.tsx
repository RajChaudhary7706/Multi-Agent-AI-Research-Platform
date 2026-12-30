"use client";

import { AgentProgress } from "@/components/AgentProgress";
import { ReportView } from "@/components/ReportView";
import { TopicForm } from "@/components/TopicForm";
import { useResearch } from "@/hooks/useResearch";

export default function ResearchPage() {
  const { steps, report, error, running, start } = useResearch();

  return (
    <main>
      <h1>Research Platform</h1>
      <p className="lead">Four agents search, summarize, write and verify a cited report.</p>
      <TopicForm running={running} onSubmit={start} />
      {steps.length > 0 && <AgentProgress steps={steps} running={running} />}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {report && <ReportView report={report} />}
    </main>
  );
}
