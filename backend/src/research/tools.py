from typing import Protocol

from tavily import AsyncTavilyClient

from .state import Source


class Searcher(Protocol):
    async def search(self, query: str, max_results: int) -> list[Source]: ...


class TavilySearcher:
    def __init__(self, api_key: str):
        self._client = AsyncTavilyClient(api_key=api_key)

    async def search(self, query: str, max_results: int) -> list[Source]:
        resp = await self._client.search(
            query=query, max_results=max_results, search_depth="basic"
        )
        seen: set[str] = set()
        sources: list[Source] = []
        for r in resp.get("results", []):
            url = r.get("url", "")
            if not url or url in seen or not r.get("content"):
                continue
            seen.add(url)
            sources.append(
                Source(id=len(sources) + 1, url=url, title=r.get("title") or url, content=r["content"])
            )
        return sources