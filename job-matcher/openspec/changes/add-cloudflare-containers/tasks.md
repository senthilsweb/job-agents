# Tasks — add-cloudflare-containers

- [x] Proposal, design, spec
- [x] `cloudflare/` Worker, Dockerfile, start.sh, wrangler.jsonc (typechecks)
- [x] Docker build host: Colima profile `cf` (vm-type vz); the default qemu VM resets registry pushes
- [x] Deploy to workers.dev; verified edge health, deep health (cold start ~5s), agent `/upload` -> API `resume_path` shares disk
- [x] `/analyze` end to end (2026-12-28): scored report from a public posting, ~15-22s incl. cold start
- [x] `POST /__restart` (x-admin-token) to apply env/secret changes (env is applied only at container start)
- [x] Image installs `job_matcher[otel]`; Arize OTLP enabled (ARIZE_SPACE_ID/ARIZE_API_KEY secrets, ARIZE_PROJECT_NAME var). Trace arrival in Arize not yet confirmed.
- [ ] LangSmith OTLP: OTEL_EXPORTER_OTLP_ENDPOINT=https://api.smith.langchain.com/otel and OTEL_EXPORTER_OTLP_HEADERS="x-api-key=<key>,Langsmith-Project=job-matcher" (needs the LangSmith key)
- [x] Cutover (2026-12-28): tunnel DNS records deleted by owner, `wrangler deploy` attached `jobmatch-api` / `jobmatch-agent` Custom Domains; both serve from the Worker
- [x] `workers_dev: false`; health check shows API and agent UP on the real hostnames; Databricks `match_sweep.py` upload+analyze flow verified (needs its own User-Agent, Cloudflare error 1010 otherwise)
- [x] Container sleeps when idle (instance `inactive` ~10 min after last request)
- [x] chat demo (mcp-chat-client repo, branch feat/cloudflare-worker) served from a Worker at jobmatch-chat.nathansweb.com; the MCP server is a stdio child of the agent service inside the container, so nothing separate to host
- [x] Update docs/DEPLOYMENT.md, README, ARCHITECTURE; health check probes `/health?deep=1`
- [x] OpenObserve removed from job-pilot (separate commit)
- [x] Playground ported to a Cloudflare Worker with the OpenNext adapter (Next 16.2.10 -> 16.5.3); `jobmatch.nathansweb.com` attached after the tunnel record was deleted; real /api/analyze verified (4.8s warm)
- [x] openapi-docs ported to a Cloudflare Worker (OpenNext); spec cached at the edge for 1h so page views do not wake the container; verified on workers.dev. Attached `jobmatch-docs.nathansweb.com` after its tunnel record was deleted; workers.dev off.
