from pydantic import BaseModel, Field


class Source(BaseModel):
    id: int 
    url: str
    title: str
    content: str


class SourceSummary(BaseModel):
    source_id: int
    key_points: list[str]


class Verification(BaseModel):
    passed: bool
    issues: list[str] = Field(default_factory=list)


class ResearchState(BaseModel):
    """Shared state passed between all nodes. Nodes return partial updates."""

    topic: str
    max_revisions: int = 2

    sources: list[Source] = Field(default_factory=list)
    summaries: list[SourceSummary] = Field(default_factory=list)

    draft: str = ""
    draft_count: int = 0 
    verification: Verification | None = None

    report: str | None = None  
    verified: bool = False
    error: str | None = None