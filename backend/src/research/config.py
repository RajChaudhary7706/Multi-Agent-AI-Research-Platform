from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    openai_api_key: str = ""
    openai_base_url: str | None = None 
    llm_model: str = "gpt-6-luna"
    tavily_api_key: str = ""

    max_sources: int = 5
    max_revisions: int = 2 
    max_source_chars: int = 6000 

@lru_cache
def get_settings() -> Settings:
    return Settings()