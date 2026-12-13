from collections.abc import AsyncIterator

from langgraph.graph import END, START, StateGraph

from .config import Settings
from .events import ErrorEvent, ReportEvent
from .llm import BaseLLM
from .nodes import ResearchNodes, route_on_error
from .state import ResearchState
from .tools import Searcher


def build_graph(llm: BaseLLM, searcher: Searcher, settings: Settings):
    n = ResearchNodes(llm, searcher, settings)
    g = StateGraph(ResearchState)

    g.add_node("search", n.search)
    g.add_node("summarize", n.summarize)
    g.add_node("write", n.write)
    g.add_node("verify", n.verify)
    g.add_node("finalize", n.finalize)

    g.add_edge(START, "search")
    g.add_conditional_edges("search", route_on_error, {"continue": "summarize", "end": END})
    g.add_conditional_edges("summarize", route_on_error, {"continue": "write", "end": END})
    g.add_edge("write", "verify")
    g.add_conditional_edges(
        "verify", n.route_after_verify, {"revise": "write", "finalize": "finalize"}
    )
    g.add_edge("finalize", END)
    return g.compile()


async def stream_research(
    graph, topic: str, max_revisions: int = 2
) -> AsyncIterator[dict]:
    """Yield typed event dicts: agent_start / agent_done ... then report or error."""
    final: ResearchState | None = None
    try:
        async for mode, chunk in graph.astream(
            {"topic": topic, "max_revisions": max_revisions},
            stream_mode=["custom", "values"],
        ):
            if mode == "custom":
                yield chunk
            else:
                final = (
                    chunk
                    if isinstance(chunk, ResearchState)
                    else ResearchState.model_validate(chunk)
                )
    except Exception as e:  
        yield ErrorEvent(message=f"{type(e).__name__}: {e}").model_dump()
        return

    if final is None or final.error or final.report is None:
        yield ErrorEvent(
            message=(final.error if final else None) or "Pipeline failed."
        ).model_dump()
        return
    yield ReportEvent(
        report=final.report,
        verified=final.verified,
        issues=final.verification.issues if final.verification else [],
        sources=[{"id": s.id, "title": s.title, "url": s.url} for s in final.sources],
        drafts=final.draft_count,
    ).model_dump()