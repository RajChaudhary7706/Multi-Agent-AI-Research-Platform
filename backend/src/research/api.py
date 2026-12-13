import json
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from .config import get_settings
from .factory import build_default_graph
from .graph import stream_research


class ResearchRequest(BaseModel):
    topic: str = Field(min_length=3, max_length=300)
    session_id: str | None = None  # used by STM in Phase 4


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.graph = build_default_graph()
    yield


app = FastAPI(title="Research Platform API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health() -> dict:
    return {"status": "ok"}


@app.post("/research")
async def research(req: ResearchRequest) -> StreamingResponse:
    settings = get_settings()

    async def sse():
        async for ev in stream_research(app.state.graph, req.topic, settings.max_revisions):
            yield f"event: {ev['type']}\ndata: {json.dumps(ev)}\n\n"

    return StreamingResponse(
        sse(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )