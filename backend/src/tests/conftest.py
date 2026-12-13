import json

import pytest

from research.config import Settings
from research.llm import BaseLLM
from research.state import Source


class FakeLLM(BaseLLM):
    """Returns queued responses per function name; records calls."""

    def __init__(self, script: dict[str, list[str]]):
        self.script = {k: list(v) for k, v in script.items()}
        self.calls: list[tuple[str, str]] = []

    async def complete(self, *, function, system, user, temperature=0.2, json_mode=False):
        self.calls.append((function, user))
        queue = self.script[function]
        return queue.pop(0) if len(queue) > 1 else queue[0]


class FakeSearcher:
    def __init__(self, sources: list[Source]):
        self.sources = sources

    async def search(self, query, max_results):
        return self.sources[:max_results]


def j(**kw) -> str:
    return json.dumps(kw)


@pytest.fixture
def sources():
    return [
        Source(id=1, url="https://a.example", title="A", content="Fact one about X."),
        Source(id=2, url="https://b.example", title="B", content="Fact two about X."),
    ]


@pytest.fixture
def settings():
    return Settings(max_revisions=2, max_sources=5)