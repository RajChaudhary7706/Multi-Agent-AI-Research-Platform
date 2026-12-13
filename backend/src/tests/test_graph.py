from conftest import FakeLLM, FakeSearcher, j

from research.graph import build_graph, stream_research

SUMMARY = j(relevant=True, key_points=["X does a thing"])
GOOD_DRAFT = "Summary of X [1]. More detail [2]."


async def run(llm, sources, settings):
    graph = build_graph(llm, FakeSearcher(sources), settings)
    return [e async for e in stream_research(graph, "topic X", settings.max_revisions)]


def last(events):
    return events[-1]


async def test_happy_path(sources, settings):
    llm = FakeLLM({
        "summarize": [SUMMARY],
        "write": [GOOD_DRAFT],
        "verify": [j(passed=True, issues=[])],
    })
    events = await run(llm, sources, settings)
    rep = last(events)
    assert rep["type"] == "report" and rep["verified"] and rep["drafts"] == 1
    assert "## Sources" in rep["report"] and "https://a.example" in rep["report"]
    agents = [e["agent"] for e in events if e["type"] == "agent_start"]
    assert agents == ["search", "summarize", "write", "verify"]


async def test_verify_failure_triggers_rewrite(sources, settings):
    llm = FakeLLM({
        "summarize": [SUMMARY],
        "write": ["Bad claim [1].", GOOD_DRAFT],
        "verify": [j(passed=False, issues=["Bad claim unsupported"]), j(passed=True, issues=[])],
    })
    rep = last(await run(llm, sources, settings))
    assert rep["verified"] and rep["drafts"] == 2
    # the rewrite prompt must contain the fact-checker feedback
    rewrite_prompt = [u for f, u in llm.calls if f == "write"][1]
    assert "Bad claim unsupported" in rewrite_prompt


async def test_gives_up_after_max_revisions(sources, settings):
    llm = FakeLLM({
        "summarize": [SUMMARY],
        "write": [GOOD_DRAFT],
        "verify": [j(passed=False, issues=["still wrong"])],
    })
    rep = last(await run(llm, sources, settings))
    assert rep["type"] == "report"
    assert not rep["verified"] and rep["drafts"] == settings.max_revisions + 1
    assert "still wrong" in rep["issues"]


async def test_invalid_citation_is_caught_without_llm(sources, settings):
    llm = FakeLLM({
        "summarize": [SUMMARY],
        "write": ["Claim [9].", GOOD_DRAFT],
        "verify": [j(passed=True, issues=[])],  # LLM is fooled, code check is not
    })
    rep = last(await run(llm, sources, settings))
    assert rep["drafts"] == 2 and rep["verified"]


async def test_no_sources_ends_with_error(settings):
    llm = FakeLLM({"summarize": [SUMMARY], "write": ["x"], "verify": ["{}"]})
    ev = last(await run(llm, [], settings))
    assert ev["type"] == "error" and "No sources" in ev["message"]
    assert llm.calls == []  # never reached the LLM


async def test_irrelevant_sources_end_with_error(sources, settings):
    llm = FakeLLM({"summarize": [j(relevant=False, key_points=[])]})
    ev = last(await run(llm, sources, settings))
    assert ev["type"] == "error" and "relevant" in ev["message"]


async def test_malformed_llm_json_is_retried(sources, settings):
    llm = FakeLLM({
        "summarize": ["not json", SUMMARY],
        "write": [GOOD_DRAFT],
        "verify": [j(passed=True, issues=[])],
    })
    assert last(await run(llm, sources, settings))["type"] == "report"