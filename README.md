# Multi-Agent AI Research Platform

Give it a topic and four agents search the web, summarize the sources, write a cited report and fact-check it.

## How it works

```mermaid
flowchart LR
    A[Search] --> B[Summarize] --> C[Write] --> D[Verify]
    D -- issues found --> C
    D -- passed --> E[Report]
```

| Agent | What it does |
| --- | --- |
| Search | Fetches web sources with Tavily |
| Summarize | Extracts key points from each source and drops irrelevant ones |
| Write | Drafts a Markdown report with `[n]` citations |
| Verify | Checks citation numbers in code, then asks the model to fact-check the draft |

A rejected draft goes back to the writer, up to `MAX_REVISIONS` times. If it still fails, the report is returned marked **Unverified**, with the open issues listed.

**Verified** means the report matches the key points taken from its sources. It does not mean the sources are reliable.

## Tech stack

- **Backend:** TypeScript, LangGraph.js, Hono, OpenAI SDK, Zod
- **Frontend:** Next.js, React
- **Runtime:** Docker Compose

## Getting started

You need [Docker](https://docs.docker.com/get-started/get-docker/), an [OpenAI API key](https://platform.openai.com/api-keys) and a [Tavily API key](https://tavily.com).

1. Create the environment file:

   ```sh
   cp backend/.env.example backend/.env
   ```

2. Put your keys in `backend/.env`.

3. Start the app:

   ```sh
   docker compose up --build
   ```

4. Open <http://localhost:3000>.

Stop it with `docker compose down`. Each research run uses paid API credit.

To print one report in the terminal instead:

```sh
docker compose run --rm --build api node dist/cli.js "How key expiry works in Redis"
```

## Configuration

Set these in `backend/.env`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | required | Model access |
| `TAVILY_API_KEY` | required | Web search |
| `LLM_MODEL` | `gpt-6-luna` | Model used by the agents |
| `OPENAI_BASE_URL` | OpenAI | Any OpenAI-compatible endpoint |
| `MAX_SOURCES` | `5` | Sources fetched per topic |
| `MAX_REVISIONS` | `2` | Rewrites allowed after a failed check |
| `MAX_SOURCE_CHARS` | `6000` | Characters read from each source |

## API

The API listens on port 8000.

| Endpoint | Description |
| --- | --- |
| `GET /health` | Returns `{"status":"ok"}` |
| `POST /research` | Takes `{"topic": "..."}` (3 to 300 characters) and streams server-sent events |

Events: `agent_start`, `agent_done`, then either `report` or `error`.

```sh
curl -N http://localhost:8000/research \
  -H "Content-Type: application/json" \
  -d '{"topic":"How key expiry works in Redis"}'
```

## Development

Tests use fake model and search clients, so they need no API keys. With Node 22 or later:

```sh
cd backend
npm ci
npm test
npm run typecheck
```

## Project structure

```
compose.yaml     starts the API and the web app
backend/
  src/           agents, graph, API and CLI
  tests/         graph and API tests
frontend/
  src/           research page, components and event stream client
```

## Security

The API has no authentication or rate limit, so Compose exposes it on this machine only. Add both before deploying it anywhere public. Web page text is treated as untrusted input, but no guardrail service is in place yet.

## Roadmap

- [x] Four-agent research pipeline
- [x] Web interface with live progress
- [ ] LLM gateway with LiteLLM and a Gemini fallback
- [ ] AWS Bedrock Guardrails
- [ ] LLM-as-judge evaluation with LangSmith
- [ ] Session memory, long-term memory and semantic cache
- [ ] Red teaming with PyRIT
- [ ] AWS infrastructure with Terraform and CI/CD with GitHub Actions
