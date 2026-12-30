"""LLM abstraction.

Every call names the *function* (summarize / write / verify). In Phase 1 that is
just a label. In Phase 2 it becomes the gateway's model alias, so the gateway
can route, fall back (OpenAI → Groq) and track metrics per agent.
"""

import json
import logging
from abc import ABC, abstractmethod
from typing import TypeVar

from openai import AsyncOpenAI
from pydantic import BaseModel, ValidationError

log = logging.getLogger(__name__)
T = TypeVar("T", bound=BaseModel)


class LLMError(RuntimeError):
    pass


class BaseLLM(ABC):
    @abstractmethod
    async def complete(
        self,
        *,
        function: str,
        system: str,
        user: str,
        json_mode: bool = False,
    ) -> str: ...

    async def complete_json(
        self, *, function: str, system: str, user: str, schema: type[T], retries: int = 1
    ) -> T:
        schema_hint = json.dumps(schema.model_json_schema())
        full_system = (
            f"{system}\n\nRespond with ONLY a JSON object that matches this JSON schema:\n"
            f"{schema_hint}"
        )
        prompt, last_err = user, None
        for _ in range(retries + 1):
            raw = await self.complete(
                function=function,
                system=full_system,
                user=prompt,
                json_mode=True,
            )
            try:
                return schema.model_validate_json(raw)
            except ValidationError as e:
                last_err = e
                log.warning("Invalid JSON from %s, retrying: %s", function, e)
                prompt = f"{user}\n\nYour previous reply was invalid ({e}). Return valid JSON only."
        raise LLMError(f"{function}: could not get valid JSON: {last_err}")


class OpenAILLM(BaseLLM):
    def __init__(self, api_key: str, model: str, base_url: str | None = None):
        self._client = AsyncOpenAI(api_key=api_key, base_url=base_url)
        self._model = model

    async def complete(
        self,
        *,
        function: str,
        system: str,
        user: str,
        json_mode: bool = False,
    ) -> str:
        kwargs = {"response_format": {"type": "json_object"}} if json_mode else {}
        resp = await self._client.chat.completions.create(
            model=self._model,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            **kwargs,
        )
        return resp.choices[0].message.content or ""