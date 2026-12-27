import { NextRequest } from "next/server";
import { genToken, getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const rows = getDb()
    .prepare("SELECT * FROM scenario_models WHERE workspace_token = ? ORDER BY priority ASC")
    .all(ws) as Array<Record<string, unknown>>;
  return jsonOk({
    scenario_models: rows.map((s) => ({
      ...s,
      periods: JSON.parse((s.periods_json as string) || "[]"),
    })),
  });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as {
    title?: string;
    provider?: string;
    service?: string;
    baseline_monthly?: number;
    discount_pct?: number;
    growth_pct?: number;
  };
  if (!body.title?.trim()) return jsonErr("Title is required");
  const base = body.baseline_monthly ?? 100000;
  const disc = body.discount_pct ?? 15;
  const growth = body.growth_pct ?? 5;
  const periods = ["2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4"].map((q, i) => {
    const b = Math.round(base * Math.pow(1 + growth / 100, i));
    const proj = Math.round(b * (1 - disc / 100));
    return {
      period: q,
      baseline_monthly: b,
      discount_pct: disc,
      growth_pct: growth,
      projected_monthly: proj,
    };
  });
  const token = genToken("scnr_mdl");
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO scenario_models (token, workspace_token, title, priority, provider, service, periods_json, created_at, updated_at)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?)`
    )
    .run(
      token,
      ws,
      body.title.trim(),
      body.provider || "aws",
      body.service || "Amazon Elastic Compute Cloud - Compute",
      JSON.stringify(periods),
      now,
      now
    );
  logAudit(ws, "create", "ScenarioModel", token, `Created Scenario Model '${body.title.trim()}'`);
  return jsonOk({ token, title: body.title.trim(), periods }, 201);
}

export async function DELETE(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const token = new URL(req.url).searchParams.get("token");
  if (!token) return jsonErr("token is required");
  getDb().prepare("DELETE FROM scenario_models WHERE token = ?").run(token);
  logAudit(ws, "delete", "ScenarioModel", token, `Deleted Scenario Model '${token}'`);
  return jsonOk({ deleted: true, token });
}
