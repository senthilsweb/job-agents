# Proposal: host job-matcher on Cloudflare Containers

> Status: **APPROVED** (2026-12-28) — owner request. Owner: @senthilsweb

## Why

The API and agent service run on a home lab behind a Cloudflare tunnel. On
2026-12-28 the tunnel origin was down for 20+ hours (HTTP 530) and the health
check alerted every 4 hours. Cloudflare Containers bills only while a container
runs and scales to zero, so a daily digest costs about the plan fee.

## What changes

- New `job-matcher/cloudflare/`: a Worker fronting ONE container that runs the
  API (:6010) and the agent service (:6011) from the same image layers.
- `/health` is answered by the Worker, so probes never wake the container.
- Existing GHCR images and the home-lab compose file are untouched.
- Cutover of `jobmatch-api` / `jobmatch-agent` hostnames is a separate, confirmed step.

## Out of scope

Playground, openapi-docs and chat-demo (static; later via Workers Static Assets).
