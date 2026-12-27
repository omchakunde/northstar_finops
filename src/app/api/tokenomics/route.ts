import { NextRequest } from "next/server";
import { getDb, logAudit } from "@/lib/db";
import { jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const db = getDb();

  const byModel = db
    .prepare(
      `SELECT provider, model, feature, team_tag,
              SUM(requests) AS requests,
              SUM(input_tokens) AS input_tokens,
              SUM(output_tokens) AS output_tokens,
              SUM(cached_tokens) AS cached_tokens,
              ROUND(SUM(cost_amount), 2) AS total_cost
       FROM llm_token_logs
       WHERE workspace_token = ?
       GROUP BY provider, model, feature, team_tag
       ORDER BY total_cost DESC`
    )
    .all(ws);

  const daily = db
    .prepare(
      `SELECT accrued_at AS date,
              SUM(requests) AS requests,
              SUM(input_tokens + output_tokens) AS total_tokens,
              ROUND(SUM(cost_amount), 2) AS cost_amount
       FROM llm_token_logs
       WHERE workspace_token = ?
       GROUP BY accrued_at
       ORDER BY accrued_at ASC`
    )
    .all(ws);

  return jsonOk({ by_model: byModel, daily });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as {
    provider?: string;
    model?: string;
    feature?: string;
    team_tag?: string;
    requests?: number;
    input_tokens?: number;
    output_tokens?: number;
    cached_tokens?: number;
    cost_amount?: number;
  };
  const db = getDb();
  const today = "2026-12-20";
  db.prepare(
    `INSERT INTO llm_token_logs (workspace_token, accrued_at, provider, model, feature, team_tag, requests, input_tokens, output_tokens, cached_tokens, cost_amount)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    ws,
    today,
    body.provider || "open_ai",
    body.model || "gpt-4o",
    body.feature || "custom-feature",
    body.team_tag || "ai-platform",
    Number(body.requests || 1000),
    Number(body.input_tokens || 500000),
    Number(body.output_tokens || 120000),
    Number(body.cached_tokens || 100000),
    Number(body.cost_amount || 14.5)
  );
  logAudit(ws, "ingest", "TokenomicsEvent", body.model || "gpt-4o", `Logged LLM token usage for ${body.model || "gpt-4o"} (${body.feature || "custom-feature"})`);
  return jsonOk({ ok: true }, 201);
}
