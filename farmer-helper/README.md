# Farmer Helper — Smart Agriculture AI Agent

Complete Problem Statement 7 (Farmer Helper) deliverable featuring:

1. **Live Full-Stack Web App** (root directory): React + Vite + Tailwind CSS + Express (`server.ts`) running an official **`@modelcontextprotocol/sdk` Streamable HTTP MCP server** (`/mcp`), a multi-server **MCP client manager** (Streamable HTTP & SSE), autonomous **Gemini AI Agent** (`@google/genai` Interactions API), live **Open-Meteo** weather forecasts, JSON databases (`data/`), independent guardrails, persistent session history, and a password-protected **Admin MCP Management Console**.
2. **Deployable Python Workshop Package** (`farmer-helper/`): Official `mcp<2` SSE server (`server.py`), Gemini autonomous agent (`agent.py`), independent safety guardrails (`guardrails.py`), Streamlit interface (`app.py`), Dockerfile, and pytest tests.

## Quick Start (Python Workshop Package)

```bash
cd farmer-helper
pip install -r requirements.txt
cp .env.example .env
# Add GEMINI_API_KEY in .env

# Run automated guardrail checks
pytest

# Terminal 1: Start the MCP server (SSE HTTP transport)
python server.py

# Terminal 2: Start the Streamlit interface (set MCP_SERVER_URL in .env)
streamlit run app.py
```

## Admin MCP Management Console & Remote HTTPS MCP Servers

- Open the **Admin** link in the web app footer to manage MCP servers, inspect discovered tools, test `tools/call`, and view live server logs.
- Configure `MCP_ADMIN_PASSCODE` in server environment variables/secrets (or use the first-run setup screen, which stores a salted `scrypt` hash in `data/admin_auth.json`).
- Optionally pre-configure remote HTTPS MCP servers using `MCP_REMOTE_SERVERS_JSON` (never embed credentials in URLs; reference env vars with `authEnvVar` or enter runtime-only Bearer tokens in memory).
- Remote MCP connections enforce HTTPS-only URLs, DNS resolution checks, and block private/RFC1918/loopback/cloud-metadata IP addresses against SSRF.
- Public farmer-facing pages never display internal MCP server details, tool names, or execution traces.

## Deploying Python MCP Server to Google Cloud Run

```bash
gcloud run deploy farmer-helper-mcp \
  --source . \
  --dockerfile farmer-helper/Dockerfile \
  --region asia-southeast1 \
  --allow-unauthenticated \
  --set-env-vars MCP_HOST=0.0.0.0

# Then set MCP_SERVER_URL="https://<cloud-run-url>/sse" and store GEMINI_API_KEY in Secret Manager.
```

## Mandatory Data Disclaimers

- **Weather**: Live Open-Meteo Geocoding & Forecast API data with retrieval timestamps.
- **Market Prices**: `SAMPLE DATA – NOT A LIVE MARKET PRICE`.
- **Agriculture Officers**: Fictional demonstration records only — not real government contacts.
- **Safety Guardrails**: Blocks pesticide names, doses, chemical spraying instructions, prompt injection, secret leaks, and unconfirmed destructive remote tool calls.
