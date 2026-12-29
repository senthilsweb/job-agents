# job-matcher on Cloudflare Containers: API (:6010) + agent service (:6011) in ONE
# container. The agent's /upload writes a file and the API's resume_path reads it,
# so both must share one filesystem (separate containers would not).
# Build context is job-matcher/ (see image_build_context in wrangler.jsonc).
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 OPENSSL_armcap=0

RUN apt-get update \
 && apt-get install -y --no-install-recommends curl gnupg ca-certificates \
 && curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
 && apt-get install -y --no-install-recommends nodejs \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY backend/ ./backend/
RUN pip install --upgrade pip && pip install "./backend[otel]" "cryptography<49"

COPY mcp/package.json mcp/package-lock.json ./mcp/
RUN cd mcp && npm ci --omit=dev --no-audit --no-fund
COPY mcp/index.js ./mcp/index.js
COPY mcp/agent-service/app.py ./mcp/agent-service/app.py
COPY cloudflare/start.sh /app/start.sh

RUN useradd --system --create-home --uid 1001 app \
 && mkdir -p /work/uploads /work/runs && chown -R app:app /app /work && chmod +x /app/start.sh
USER app

ENV API_UPLOAD_DIR=/work/uploads AGENT_UPLOAD_DIR=/work/uploads \
    JOBMATCHER_API_URL=http://127.0.0.1:6010
EXPOSE 6010 6011
# Bump to force a container rollout (env vars apply only at container start).
ENV BUILD_REV=3
CMD ["/app/start.sh"]
