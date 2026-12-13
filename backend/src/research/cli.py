import argparse
import asyncio

from .config import get_settings
from .factory import build_default_graph
from .graph import stream_research


async def _run(topic: str) -> None:
    settings = get_settings()
    graph = build_default_graph(settings)
    async for ev in stream_research(graph, topic, settings.max_revisions):
        t = ev["type"]
        if t == "agent_start":
            suffix = f" (draft {ev['draft'] + 1})" if ev["agent"] == "write" and ev["draft"] else ""
            print(f"→ {ev['agent']}{suffix} ...")
        elif t == "agent_done":
            print(f"✓ {ev['agent']} [{ev['duration_ms']} ms] {ev['detail']}")
        elif t == "report":
            print("\n" + "=" * 70 + "\n")
            print(ev["report"])
            status = "VERIFIED" if ev["verified"] else "UNVERIFIED"
            print(f"\n[{status} after {ev['drafts']} draft(s)]")
            for issue in ev["issues"]:
                print(f"  ! {issue}")
        elif t == "error":
            print(f"\nERROR: {ev['message']}")


def main() -> None:
    p = argparse.ArgumentParser(description="Run the research pipeline")
    p.add_argument("topic")
    asyncio.run(_run(p.parse_args().topic))


if __name__ == "__main__":
    main()