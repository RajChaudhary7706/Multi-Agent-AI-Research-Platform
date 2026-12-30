import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

import type { Report } from "@/lib/types";

export function ReportView({ report }: { report: Report }) {
  // The API appends its own source list; show the structured one instead.
  const marker = report.report.lastIndexOf("\n## Sources\n");
  const body = marker === -1 ? report.report : report.report.slice(0, marker);

  return (
    <article className="report">
      <p className={report.verified ? "badge verified" : "badge unverified"}>
        {report.verified ? "Verified" : "Unverified"} after {report.drafts} draft
        {report.drafts === 1 ? "" : "s"}
      </p>
      {report.issues.length > 0 && (
        <ul className="issues">
          {report.issues.map((issue, i) => (
            <li key={i}>{issue}</li>
          ))}
        </ul>
      )}

      {/* The text derives from untrusted web pages: no raw HTML, no remote images. */}
      <Markdown
        remarkPlugins={[remarkGfm]}
        disallowedElements={["img"]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {body}
      </Markdown>

      <h2>Sources</h2>
      <ul className="sources">
        {report.sources.map((source) => (
          <li key={source.id}>
            [{source.id}]{" "}
            {/^https?:\/\//i.test(source.url) ? (
              <a href={source.url} target="_blank" rel="noopener noreferrer">
                {source.title}
              </a>
            ) : (
              source.title
            )}
          </li>
        ))}
      </ul>
    </article>
  );
}
