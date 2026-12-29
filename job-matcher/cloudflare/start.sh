#!/bin/sh
# Run both services; if either exits, exit so the container restarts clean.
cd /work
uvicorn job_matcher.api:app --host 0.0.0.0 --port 6010 &
API=$!
(cd /app/mcp/agent-service && exec uvicorn app:app --host 0.0.0.0 --port 6011) &
AGENT=$!
trap 'kill $API $AGENT 2>/dev/null' TERM INT
while kill -0 $API 2>/dev/null && kill -0 $AGENT 2>/dev/null; do sleep 2; done
kill $API $AGENT 2>/dev/null
exit 1
