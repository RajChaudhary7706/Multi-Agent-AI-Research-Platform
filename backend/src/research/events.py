"""Typed events streamed to the UI (and later: guardrail_block, cache_hit, ...)."""

from typing import Annotated, Literal

from langgraph.config import get_stream_writer
from pydantic import BaseModel, Field


class AgentStart(BaseModel):
    type: Literal["agent_start"] = "agent_start"
    agent: str
    draft: int = 0


class AgentDone(BaseModel):
    type: Literal["agent_done"] = "agent_done"
    agent: str
    duration_ms: int
    detail: str = ""


class ReportEvent(BaseModel):
    type: Literal["report"] = "report"
    report: str
    verified: bool
    issues: list[str]
    sources: list[dict]
    drafts: int


class ErrorEvent(BaseModel):
    type: Literal["error"] = "error"
    message: str


Event = Annotated[
    AgentStart | AgentDone | ReportEvent | ErrorEvent, Field(discriminator="type")
]


def emit(event: BaseModel) -> None:
    """Push an event onto the graph's custom stream. No-op outside a graph run."""
    try:
        writer = get_stream_writer()
    except RuntimeError:
        return
    writer(event.model_dump())