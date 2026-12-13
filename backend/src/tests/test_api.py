import json

from conftest import FakeLLM, FakeSearcher, j
from fastapi.testclient import TestClient

from research import api
from research.config import Settings
from research.graph import build_graph


def test_sse_stream(sources):
    settings = Settings()
    llm = FakeLLM({
        "summarize": [j(relevant=True, key_points=["p"])],
        "write": ["Text [1]."],
        "verify": [j(passed=True, issues=[])],
    })
    api.build_default_graph = lambda: build_graph(llm, FakeSearcher(sources), settings)

    with TestClient(api.app) as client:
        r = client.post("/research", json={"topic": "topic X"})
    assert r.headers["content-type"].startswith("text/event-stream")
    events = [
        json.loads(line[6:]) for line in r.text.splitlines() if line.startswith("data: ")
    ]
    assert events[0]["type"] == "agent_start"
    assert events[-1]["type"] == "report"


def test_rejects_short_topic():
    with TestClient(api.app) as client:
        assert client.post("/research", json={"topic": "x"}).status_code == 422