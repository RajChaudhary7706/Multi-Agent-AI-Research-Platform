import { loadSettings } from "./config.js";
import { buildDefaultGraph } from "./factory.js";
import { streamResearch } from "./graph.js";

const topic = process.argv[2];
if (!topic) {
  console.error('Usage: research "<topic>"');
  process.exit(2);
}

const settings = loadSettings();
for await (const ev of streamResearch(buildDefaultGraph(settings), topic, settings.maxRevisions)) {
  if (ev.type === "agent_start") {
    const suffix = ev.agent === "write" && ev.draft ? ` (draft ${ev.draft + 1})` : "";
    console.log(`→ ${ev.agent}${suffix} ...`);
  } else if (ev.type === "agent_done") {
    console.log(`✓ ${ev.agent} [${ev.duration_ms} ms] ${ev.detail}`);
  } else if (ev.type === "report") {
    console.log(`\n${"=".repeat(70)}\n`);
    console.log(ev.report);
    console.log(`\n[${ev.verified ? "VERIFIED" : "UNVERIFIED"} after ${ev.drafts} draft(s)]`);
    for (const issue of ev.issues) console.log(`  ! ${issue}`);
  } else {
    console.log(`\nERROR: ${ev.message}`);
    process.exitCode = 1;
  }
}
