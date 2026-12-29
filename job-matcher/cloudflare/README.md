# job-matcher on Cloudflare Containers

A Worker fronting one container that runs the API (:6010) and the agent
service (:6011) on a shared disk, because the agent's `/upload` writes a file
that the API reads through `resume_path`.

| Host | Port | Routes |
|---|---|---|
| `jobmatch-api.nathansweb.com` | 6010 | `/analyze`, `/resume/jsonresume`, `/health` |
| `jobmatch-agent.nathansweb.com` | 6011 | `/upload`, `/health` |

- `/health` is answered by the Worker, so probes never wake the container.
  `/health?deep=1` reaches the container (cold start about 5 s).
- The container sleeps after 5 idle minutes and is billed only while running.
- The disk is ephemeral; nothing is persisted.
- Clients must send their own `User-Agent`. Cloudflare blocks the bare
  `Python-urllib` one (error 1010).

## Deploy

Needs Wrangler logged in (`npx wrangler login`) and a Docker engine with
buildx. Wrangler builds `Dockerfile` for linux/amd64 and pushes it.

```bash
cd job-matcher/cloudflare
npm install
npx wrangler deploy
```

On Apple Silicon with Colima, pushes can reset connections on the default
qemu VM; use a `vz` profile: `colima start cf --vm-type vz`, then
`docker context use colima-cf`.

## Secrets and variables

| Name | Kind | Purpose |
|---|---|---|
| `OPENAI_API_KEY` | secret | model calls |
| `ADMIN_TOKEN` | secret | guards `POST /__restart` |
| `ARIZE_SPACE_ID`, `ARIZE_API_KEY` | secret | Arize traces |
| `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_HEADERS` | optional | any generic OTLP backend, e.g. LangSmith |
| `MODEL_ANALYST`, `ARIZE_PROJECT_NAME` | var (wrangler.jsonc) | model and Arize project |

Set a secret with `printf '%s' "$VALUE" | npx wrangler secret put NAME`.

## Apply an env or secret change

The container reads its environment only when it starts, so restart it:

```bash
curl -X POST -H "x-admin-token: $ADMIN_TOKEN" https://jobmatch-api.nathansweb.com/__restart
```

## Roll back

Check out the previous commit and run `npx wrangler deploy`, or use
`npx wrangler rollback` for the Worker. The GHCR images and the home-lab
compose stack are untouched, so the old setup still works as a fallback.
