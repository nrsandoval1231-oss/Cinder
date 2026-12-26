# Cinder

A local-first web data API and developer console, built independently from REA-observed public Firecrawl capabilities.

## Run

```sh
npm install
npm run dev
```

The Vite console listens on port 7100 by default and proxies to the local API on port 8787. CLI host and port arguments are forwarded to Vite.

## Capabilities

- `POST /api/scrape`: clean markdown, HTML, metadata, and links from one public HTML page.
- `POST /api/crawl`: bounded same-origin crawling with page and depth limits.
- `POST /api/map`: discover same-origin links on a page.
- `POST /api/search`: live results from DuckDuckGo's public HTML endpoint; availability and rate limits depend on that provider.
- `POST /api/extract`: deterministic typed extraction with JSON Schema and CSS selectors, including arrays, nested objects, required fields, and absolute URL attributes.
- Optional JavaScript rendering for Scrape, Crawl, Map, and Extract with `"render": true`.
- Local run history, usage summaries, exportable JSON, and development API keys.

JavaScript rendering uses an installed Chrome, Chromium, or Edge through `playwright-core`. Cinder looks in standard installation locations; set `CINDER_CHROME_PATH` to the browser executable if it is installed elsewhere. A rendering-enabled crawl shares one browser process across its pages. Extraction is deterministic rather than AI-based, and arrays currently contain scalar values rather than objects.

The API blocks private and loopback network targets by default, including browser subrequests and redirects. For an intentionally isolated local test fixture only, set `CINDER_ALLOW_PRIVATE_URLS=1`. Do not use that override on an untrusted or shared instance. Request timeout is 15 seconds and response size is capped at 3 MB.

Development keys are stored in `data/store.json`. The local server currently binds to `127.0.0.1` and does not enforce API-key authorization; add enforcement before exposing it to other machines.

## REA provenance

`evidence/` contains the read-only capture scenario and REA Evidence. The shared Firecrawl team URL redirected to sign-in, so no private workspace behavior was observed. `agent-env/` is the exported REA AgentEnv with two read tools, no served writes, and one withheld monitoring write. Its second capture partially replayed the scenario; this limitation is retained in the Evidence.

## Checks

```sh
npm test
npm run build
```

## Builder handoff

[STATE.md](STATE.md) · [MISSION.md](MISSION.md) · [AGENTS.md](AGENTS.md) · [CLAUDE.md](CLAUDE.md) · [MEMORY.md](MEMORY.md)

[README.md](README.md) · [verify.mjs](scripts/verify.mjs)
