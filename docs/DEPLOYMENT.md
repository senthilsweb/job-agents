# Deployment

At the end you will know where each of the six images runs, what to set in
GitHub, on Cloudflare and on the home lab, and how to verify and roll back.

## What runs where

| Image | Runs on | Started by |
|---|---|---|
| `job-scout` | GitHub Actions runner | `job-scout daily trends` workflow (11:00 UTC) |
| `job-pilot` | GitHub Actions runner | `job-pilot daily digest` workflow (after trends) |
| job-matcher API and agent service | Cloudflare Containers | `wrangler deploy` in `job-matcher/cloudflare` (one container, ports 6010 and 6011) |
| `agent-job-matcher` | home lab (fallback) | `docker compose` (port 6010) |
| `agent-job-matcher-agent-service` | home lab (fallback) | `docker compose` (port 6011) |
| playground | Cloudflare Worker (OpenNext) | `npm run cf:deploy` in `job-matcher/playground` (`jobmatch.nathansweb.com`) |
| `agent-job-matcher-playground` | home lab (fallback) | `docker compose` (port 6012) |
| openapi-docs | Cloudflare Worker (OpenNext) | `npm run cf:deploy` in `job-matcher/openapi-docs` (`jobmatch-docs.nathansweb.com`) |
| `agent-job-matcher-openapi-docs` | home lab (fallback) | `docker compose` (port 6013) |

The API and agent that job-pilot and job-scout call run on Cloudflare at
`jobmatch-api` and `jobmatch-agent` on the project domain (see
`job-matcher/cloudflare/README.md`); the container is
built by Wrangler, not pulled from GHCR. The home lab's compose file is in a
separate private repo and still pulls the GHCR images by name (the
API, agent, playground and openapi-docs remain fallbacks).
**Image names never change**, so a rebuild needs only a pull.

The chat demo (`jobmatch-chat.nathansweb.com`) runs as a Cloudflare Worker
(static page plus a generated `runtime-config.js` that points at the agent
service). It is built and deployed from the separate `mcp-chat-client` repo
with `npx wrangler deploy`, not from here. `chat-demo` in
`job-matcher/docker-compose.yaml` (the `ghcr.io/senthilsweb/mcp-chat-client`
image) is the home-lab fallback.

The MCP server is not a separate service: the agent service starts
`mcp/index.js` as a stdio child process inside the same container.

## How images are built

Builds start automatically on push to `main`, and only for the images whose
inputs changed. "Inputs" means what the Dockerfile `COPY`s, not the whole
directory, so docs, specs, markdown, tests and the daily parquet never build
anything.

| Image | Rebuilt when these change | Never rebuilt by |
|---|---|---|
| `job-scout` | `job-scout/tools`, `templates`, `docker`, `Dockerfile`, `config.yaml` | docs, specs, data, notebooks |
| `job-pilot` | `job-pilot/pipeline`, `templates`, `inputs` (resumes), `config.yaml`, `run.py`, `pyproject.toml`, `Dockerfile`, and `job-scout/config.yaml` | docs, specs, tests, tools |
| `agent-job-matcher` | `job-matcher/backend/job_matcher`, `backend/pyproject.toml`, `Dockerfile` | docs, specs, tests, evals, changelog |
| `agent-job-matcher-agent-service` | the backend files above, `mcp/package*.json`, `mcp/index.js`, `mcp/agent-service/{app.py,Dockerfile}` | docs, specs, `mcp/test`, READMEs |
| `agent-job-matcher-playground` | `job-matcher/playground/**` | markdown |
| `agent-job-matcher-openapi-docs` | `job-matcher/openapi-docs/**` | markdown |

Shared inputs fan out correctly: `job-scout/config.yaml` rebuilds both
`job-scout` and `job-pilot`; the matcher backend rebuilds the API and the
agent service but not the two web apps.

| Workflow | How it selects |
|---|---|
| `job-scout-image.yml` | `paths:` filter |
| `job-pilot-image.yml` | `paths:` filter starts it; tests run, then a `changes` job diffs the push and builds only if an image input changed (a tests-only push runs tests and stops) |
| `job-matcher-images.yml` | `paths:` filter starts it; `detect-changed-images.sh` returns the matrix of impacted images |

Always everything: a manual dispatch, a `job-matcher-v*` release tag (so every
matcher image gets the version tag), and any edit to the build workflow or
detector itself.

### Changing what an image copies

When a Dockerfile gains or loses a `COPY`, update the matching `paths:` list
and, for the matcher, the `COMPONENTS` table in
`job-matcher/scripts/detect-changed-images.sh`. Then run
`bash job-matcher/scripts/test-detect-changed-images.sh`; CI runs it on every
matcher build too. A path missing from the table means a stale `latest`, so
when unsure, add it.

Docker builds run from the repo root because job-pilot's image also copies
`job-scout/config.yaml`.

## One-time GitHub setup

### Secrets

| Secret | Used by | Purpose |
|---|---|---|
| `JOBMATCH_API_BASE`, `JOBMATCH_AGENT_BASE` | pilot, health | public URLs of the matcher API and agent (the Cloudflare custom domains) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | pilot, health | Gmail SMTP (app password) |
| `DIGEST_FROM`, `DIGEST_TO` | pilot, health | sender and recipient(s); `DIGEST_TO` may be comma-separated |
| `LETTERHEAD_PHONE` | pilot | phone for letters and resumes (repo copies are scrubbed) |
| `TYPESAFE_API_KEY` | pilot, health | Jev key (console.typesafe.ai/keys) |
| `LANGSMITH_API_KEY` | pilot | optional; tracing is off when empty |
| `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_HEADERS` | pilot | unused since OpenObserve was removed; safe to delete |
| `PHOENIX_COLLECTOR_ENDPOINT`, `PHOENIX_CLIENT_HEADERS` | pilot, health | Arize; endpoint is the base `https://otlp.arize.com`, **without** `/v1` |

Secrets are write-only in GitHub. To move them between repos, use a one-off
workflow in the source repo that reads them and runs `gh secret set` with a
short-lived token.

### Variables

| Variable | Values | Default |
|---|---|---|
| `JEV_MODE` | `off`, `shadow`, `enforce` | `off` |

A manual run can override it with the `jev_mode` input.

### GHCR package access

For each of the six packages: **Package settings → Manage Actions access →
Add Repository → `job-agents` → Write**. Without this the first push fails
with `permission_denied`.

### Pages

Settings → Pages → Source: GitHub Actions. The single deployer is
`site.yml`; the site resolves at `https://www.senthilsweb.com/job-agents/`.

## Baseline continuity

job-pilot compares today's parquet against the `trends/YYYYMMDD` tag of its
last successful run, resolved from this repo's tags. A new repo needs at
least one tag on or before yesterday:

```bash
git tag trends/YYYYMMDD <commit-with-that-parquet> && git push origin trends/YYYYMMDD
```

A run that finds no tag within 8 days fails loudly rather than guess.

## Deploy the matcher on Cloudflare

```bash
cd job-matcher/cloudflare
npx wrangler deploy
curl -fsS "https://jobmatch-api.nathansweb.com/health?deep=1"
curl -fsS "https://jobmatch-agent.nathansweb.com/health?deep=1"
```

Secrets, restarts and rollback are in
`job-matcher/cloudflare/README.md`.
If a client gets Cloudflare error 1010, it is sending a default
`Python-urllib` User-Agent; set a custom one.

## Deploy the home lab (fallback and front ends)

```bash
docker compose pull
docker compose up -d
curl -fsS https://jobmatch-api.nathansweb.com/health
curl -fsS https://jobmatch-agent.nathansweb.com/health
```

## Verify after any deploy

1. Actions → `job-pilot health check` → Run workflow with `force_email=true`
   (and `trace_probe=true` to send one real span). All probes should be UP
   and an email should arrive.
2. Actions → `job-pilot daily digest` → Run workflow. The log line
   `jev: mode=… asked=… errors=0` confirms the gate; the final line reports
   `new, matched, PDFs, failures`.
3. Check all six packages show a fresh `latest`.

## Roll out and roll back Jev

| Step | Setting |
|---|---|
| Observe | `JEV_MODE=shadow`: Jev runs, nothing changes, disagreements in the digest |
| Decide | `JEV_MODE=enforce` after reviewing disagreements |
| Roll back | `JEV_MODE=off` (or unset the variable): byte-for-byte the string rules |

No code change or redeploy is needed for any of these.

## Roll back an image

For the matcher on Cloudflare, redeploy the previous commit (`npx wrangler
deploy`) or run `npx wrangler rollback`. On the home lab, pull a previous
digest or tag (`docker compose pull` with the tag pinned in the compose
file). For job-pilot, revert the commit; the image rebuilds on main.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Run is green but nothing matched | matcher API or agent unreachable or failing; check the health-check email |
| Health probe shows HTTP 5xx or "no Container instance available" | container still provisioning after a deploy, or at its instance limit; wait and retry |
| Matcher changes not taking effect after a secret change | the container reads its env only at start; `POST /__restart` |
| `no trends tag found within 8 days` | missing baseline tags (see Baseline continuity) |
| `permission_denied` pushing an image | package not linked to this repo (GHCR package access) |
| Spans missing in Arize, HTTP 200 on export | endpoint ends in `/v1` (path doubles) or project name not set |
| No email, red run | `RUN_PAID_MATCH` not `1`, SMTP secrets wrong, or the trends parquet unreachable |
