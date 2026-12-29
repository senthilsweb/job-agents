import { Container, getContainer, switchPort } from "@cloudflare/containers";

interface Env {
  JOBMATCHER: DurableObjectNamespace<JobMatcher>;
  ADMIN_TOKEN?: string;
  OPENAI_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
  MODEL_ANALYST?: string;
  MODEL_CHAT?: string;
  OTEL_EXPORTER_OTLP_ENDPOINT?: string;
  OTEL_EXPORTER_OTLP_HEADERS?: string;
  PHOENIX_COLLECTOR_ENDPOINT?: string;
  OBSERVABILITY_SINK?: string;
  ARIZE_SPACE_ID?: string;
  ARIZE_API_KEY?: string;
  ARIZE_PROJECT_NAME?: string;
}

const API_PORT = 6010;
const AGENT_PORT = 6011;

export class JobMatcher extends Container<Env> {
  defaultPort = API_PORT;
  sleepAfter = "5m"; // scale to zero after 5 idle minutes; billed only while running
  constructor(ctx: DurableObjectState<{}>, env: Env) {
    super(ctx, env);
    const pass = ["OPENAI_API_KEY", "ANTHROPIC_API_KEY", "MODEL_ANALYST", "MODEL_CHAT",
      "OTEL_EXPORTER_OTLP_ENDPOINT", "OTEL_EXPORTER_OTLP_HEADERS",
      "PHOENIX_COLLECTOR_ENDPOINT", "OBSERVABILITY_SINK",
      "ARIZE_SPACE_ID", "ARIZE_API_KEY", "ARIZE_PROJECT_NAME"] as const;
    const vars: Record<string, string> = { LOG_LEVEL: "INFO" };
    for (const k of pass) if (env[k]) vars[k] = env[k] as string;
    this.envVars = vars;
  }
}

// Which service a request targets: the agent hostname (jobmatch-agent.*) or the
// /agent prefix (for workers.dev, which has a single hostname) -> :6011; else :6010.
function route(url: URL): { port: number; path: string } {
  if (url.hostname.startsWith("jobmatch-agent")) return { port: AGENT_PORT, path: url.pathname };
  if (url.pathname === "/agent" || url.pathname.startsWith("/agent/"))
    return { port: AGENT_PORT, path: url.pathname.slice("/agent".length) || "/" };
  return { port: API_PORT, path: url.pathname };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { port, path } = route(url);

    // /health is answered by the Worker so uptime probes never wake (or bill) the
    // container. /health?deep=1 proxies to the container (this will cold-start it).
    // Browser widgets (the chat demo's status pill) fetch it cross-origin, so it
    // carries the same open CORS policy the agent service itself uses.
    if (path === "/health" && !url.searchParams.has("deep")) {
      const cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "*", "access-control-allow-headers": "*" };
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
      return Response.json({ status: "ok", edge: true, service: port === AGENT_PORT ? "agent" : "api" }, { headers: cors });
    }

    // Token-guarded: stop the container so the next request starts it with fresh
    // env vars/secrets (env is applied only at container start).
    if (path === "/__restart" && request.method === "POST") {
      const ok = env.ADMIN_TOKEN && request.headers.get("x-admin-token") === env.ADMIN_TOKEN;
      if (!ok) return new Response("forbidden", { status: 403 });
      await getContainer(env.JOBMATCHER, "main").destroy();
      return Response.json({ restarted: true });
    }

    const target = new URL(request.url);
    target.pathname = path;
    const proxied = new Request(target, request);
    return getContainer(env.JOBMATCHER, "main").fetch(switchPort(proxied, port));
  },
} satisfies ExportedHandler<Env>;
