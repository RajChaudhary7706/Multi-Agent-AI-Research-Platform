import asyncio
import functools
import re
import time
from collections.abc import Callable

from pydantic import BaseModel

from . import prompts
from .config import Settings
from .events import AgentDone, AgentStart, emit
from .llm import BaseLLM
from .state import ResearchState, SourceSummary, Verification
from .tools import Searcher

class SummaryOut(BaseModel):
    relevant: bool
    key_points: list[str] = []


def agent(name: str, describe: Callable[[dict], str]):
    """Wrap a node so it emits agent_start / agent_done events with timing."""

    def decorator(fn):
        @functools.wraps(fn)
        async def wrapper(self, state: ResearchState) -> dict:
            emit(AgentStart(agent=name, draft=state.draft_count))
            t0 = time.perf_counter()
            update = await fn(self, state)
            emit(
                AgentDone(
                    agent=name,
                    duration_ms=int((time.perf_counter() - t0) * 1000),
                    detail=describe(update),
                )
            )
            return update

        return wrapper

    return decorator


class ResearchNodes:
    def __init__(self, llm: BaseLLM, searcher: Searcher, settings: Settings):
        self.llm = llm
        self.searcher = searcher
        self.settings = settings

    @agent("search", lambda u: f"{len(u.get('sources', []))} sources")
    async def search(self, state: ResearchState) -> dict:
        sources = await self.searcher.search(state.topic, self.settings.max_sources)
        if not sources:
            return {"error": "No sources found for this topic."}
        return {"sources": sources}

    @agent("summarize", lambda u: f"{len(u.get('summaries', []))} summaries")
    async def summarize(self, state: ResearchState) -> dict:
        async def one(source) -> SourceSummary | None:
            text = source.content[: self.settings.max_source_chars]
            out = await self.llm.complete_json(
                function="summarize",
                system=prompts.SUMMARIZE_SYSTEM,
                user=f"Topic: {state.topic}\n\n<source>\n{text}\n</source>",
                schema=SummaryOut,
            )
            if not out.relevant or not out.key_points:
                return None
            return SourceSummary(source_id=source.id, key_points=out.key_points)

        results = await asyncio.gather(*(one(s) for s in state.sources))
        summaries = [r for r in results if r]
        if not summaries:
            return {"error": "None of the retrieved sources were relevant."}
        return {"summaries": summaries}

    @agent("write", lambda u: f"draft #{u['draft_count']}")
    async def write(self, state: ResearchState) -> dict:
        user = f"Topic: {state.topic}\n\nKey points by source:\n{_format_summaries(state)}"
        if state.verification and not state.verification.passed:
            issues = "\n".join(f"- {i}" for i in state.verification.issues)
            user += (
                f"\n\nYour previous draft was rejected by the fact-checker.\n"
                f"Previous draft:\n{state.draft}\n\nFix these issues:\n{issues}"
            )
        draft = await self.llm.complete(
            function="write", system=prompts.WRITE_SYSTEM, user=user, temperature=0.3
        )
        return {"draft": draft.strip(), "draft_count": state.draft_count + 1}

    @agent("verify", lambda u: "passed" if u["verification"].passed else "issues found")
    async def verify(self, state: ResearchState) -> dict:
        # Deterministic check first: every [n] must reference a real source.
        valid_ids = {s.id for s in state.sources}
        cited = {int(n) for n in re.findall(r"\[(\d+)\]", state.draft)}
        issues = [f"Citation [{n}] does not match any source." for n in sorted(cited - valid_ids)]
        if not cited:
            issues.append("The report contains no citations.")

        out = await self.llm.complete_json(
            function="verify",
            system=prompts.VERIFY_SYSTEM,
            user=f"Key points:\n{_format_summaries(state)}\n\nDraft report:\n{state.draft}",
            schema=Verification,
        )
        issues += out.issues
        return {"verification": Verification(passed=out.passed and not issues, issues=issues)}

    def route_after_verify(self, state: ResearchState) -> str:
        if state.verification and state.verification.passed:
            return "finalize"
        return "revise" if state.draft_count <= state.max_revisions else "finalize"

    async def finalize(self, state: ResearchState) -> dict:
        lines = [f"[{s.id}] [{s.title}]({s.url})" for s in state.sources]
        report = f"{state.draft}\n\n## Sources\n" + "\n".join(lines)
        return {
            "report": report,
            "verified": bool(state.verification and state.verification.passed),
        }


def route_on_error(state: ResearchState) -> str:
    return "end" if state.error else "continue"


def _format_summaries(state: ResearchState) -> str:
    by_id = {s.id: s for s in state.sources}
    blocks = []
    for sm in state.summaries:
        src = by_id[sm.source_id]
        points = "\n".join(f"  - {p}" for p in sm.key_points)
        blocks.append(f"[{sm.source_id}] {src.title}\n{points}")
    return "\n\n".join(blocks)