# Design — add-cloudflare-containers

- **One container, two ports.** The agent's `/upload` writes a file; the API's
  `resume_path` reads it. Separate containers share no disk, so both processes
  run in one image (`cloudflare/start.sh`), sharing `/work/uploads`.
  `JOBMATCHER_API_URL=http://127.0.0.1:6010`.
- **Routing.** Worker picks the port: host `jobmatch-agent.*` or path `/agent/*`
  (workers.dev has one hostname) -> 6011, else 6010.
- **Scale to zero.** `sleepAfter = 5m`; `max_instances = 2`; instance `basic`.
- **State.** Disk is ephemeral; uploads are per-request staging only. Runs are not persisted.
- **Secrets.** Worker secrets (`wrangler secret put`), passed to the container as env vars.
- **Cold start.** First request after idle waits a few seconds; acceptable for the daily digest.
- **Cutover.** Attach custom domains only after workers.dev verification; remove the tunnel
  public hostnames first. Rollback = re-add tunnel hostnames, detach the Worker domains.
