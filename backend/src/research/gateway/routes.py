from dataclasses import dataclass

from ..config import Settings

# Groq exposes an OpenAI-compatible API, so one SDK covers both providers.
PROVIDER_BASE_URLS: dict[str, str | None] = {
    "openai": None,  # SDK default
    "groq": "https://api.groq.com/openai/v1",
}


@dataclass(frozen=True)
class Target:
    provider: str
    model: str


@dataclass(frozen=True)
class Route:
    targets: tuple[Target, ...]  # first = primary, the rest = fallbacks in order
    timeout_s: float = 60.0


def build_routes(s: Settings) -> dict[str, Route]:
    """One route per agent. The key must match the `function=` the agents pass."""
    small = (Target("openai", s.openai_model_small), Target("groq", s.groq_model_small))
    main = (Target("openai", s.openai_model_main), Target("groq", s.groq_model_main))
    return {
        "summarize": Route(small, s.llm_timeout_s),
        "write": Route(main, s.llm_timeout_s),
        "verify": Route(main, s.llm_timeout_s),
    }