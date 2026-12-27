import { NextResponse } from "next/server";
import { getDb } from "./db";
import { ensureSeeded } from "./seed";

export function resolveWorkspaceToken(reqUrl?: string | null): string {
  const { workspaceToken } = ensureSeeded();
  if (!reqUrl) return workspaceToken;
  try {
    const url = new URL(reqUrl, "http://localhost");
    const ws = url.searchParams.get("workspace_token");
    if (ws) {
      const row = getDb()
        .prepare("SELECT token FROM workspaces WHERE token = ?")
        .get(ws) as { token: string } | undefined;
      if (row) return row.token;
    }
  } catch {
    // ignore malformed URL
  }
  return workspaceToken;
}

export function jsonOk(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

export function jsonErr(message: string, status = 400): NextResponse {
  return NextResponse.json({ errors: [message] }, { status });
}

export function parseCsv(csvText: string): Array<Record<string, string>> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitLine(lines[0]).map((h) => h.toLowerCase());
  const rows: Array<Record<string, string>> = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = splitLine(lines[i]);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? "";
    });
    rows.push(obj);
  }
  return rows;
}

export const SUPPORTED_PROVIDERS = [
  { id: "aws", name: "AWS", category: "Cloud", color: "#FF9900" },
  { id: "azure", name: "Microsoft Azure", category: "Cloud", color: "#0078D4" },
  { id: "gcp", name: "Google Cloud", category: "Cloud", color: "#4285F4" },
  { id: "kubernetes", name: "Kubernetes", category: "Container", color: "#326CE5" },
  { id: "snowflake", name: "Snowflake", category: "Data", color: "#29B5E8" },
  { id: "databricks", name: "Databricks", category: "Data", color: "#FF3621" },
  { id: "datadog", name: "Datadog", category: "Observability", color: "#632CA6" },
  { id: "open_ai", name: "OpenAI", category: "AI / LLM", color: "#10A37F" },
  { id: "anthropic", name: "Anthropic", category: "AI / LLM", color: "#D97757" },
  { id: "openrouter", name: "OpenRouter", category: "AI / LLM", color: "#6366F1" },
  { id: "xai", name: "xAI", category: "AI / LLM", color: "#111827" },
  { id: "mongo", name: "MongoDB Atlas", category: "Database", color: "#00ED64" },
  { id: "fastly", name: "Fastly", category: "CDN", color: "#FF282D" },
  { id: "cloudflare", name: "Cloudflare", category: "CDN", color: "#F38020" },
  { id: "new_relic", name: "New Relic", category: "Observability", color: "#008C99" },
  { id: "confluent", name: "Confluent", category: "Streaming", color: "#173361" },
  { id: "planetscale", name: "PlanetScale", category: "Database", color: "#111827" },
  { id: "clickhouse", name: "ClickHouse Cloud", category: "Data", color: "#FFCC00" },
  { id: "temporal", name: "Temporal Cloud", category: "Workflows", color: "#141414" },
  { id: "github", name: "GitHub", category: "DevTools", color: "#24292F" },
  { id: "vercel", name: "Vercel", category: "Platform", color: "#000000" },
  { id: "twilio", name: "Twilio", category: "Comms", color: "#F22F46" },
  { id: "oracle", name: "Oracle Cloud", category: "Cloud", color: "#F80000" },
  { id: "custom_provider", name: "Custom Provider (FOCUS / CSV)", category: "Custom", color: "#7B57FF" },
];
