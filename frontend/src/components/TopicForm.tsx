"use client";

import { useState } from "react";

type Props = { running: boolean; onSubmit: (topic: string) => void };

export function TopicForm({ running, onSubmit }: Props) {
  const [topic, setTopic] = useState("");
  const ready = !running && topic.trim().length >= 3;

  return (
    <form
      className="topic-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onSubmit(topic.trim());
      }}
    >
      <input
        value={topic}
        onChange={(e) => setTopic(e.target.value)}
        placeholder="What should I research?"
        aria-label="Research topic"
        maxLength={300}
      />
      <button disabled={!ready}>{running ? "Researching…" : "Research"}</button>
    </form>
  );
}
