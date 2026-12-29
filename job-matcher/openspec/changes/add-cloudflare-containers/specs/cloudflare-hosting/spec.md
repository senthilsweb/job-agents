# Spec: cloudflare-hosting

- `GET /health` on either hostname returns 200 `{"status":"ok","edge":true}` without starting the container.
- `GET /health?deep=1` returns the container's own health response.
- `POST /analyze` on the API host behaves as on the home lab.
- `POST /upload` on the agent host returns a server path that `POST /analyze` (`resume_path`) accepts.
- The container is stopped after 5 idle minutes.
