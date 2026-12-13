from .config import Settings, get_settings
from .graph import build_graph
from .llm import OpenAILLM
from .tools import TavilySearcher


def build_default_graph(settings: Settings | None = None):
    s = settings or get_settings()
    llm = OpenAILLM(api_key=s.openai_api_key, model=s.llm_model, base_url=s.openai_base_url)
    return build_graph(llm, TavilySearcher(s.tavily_api_key), s)