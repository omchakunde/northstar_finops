import { NextRequest } from "next/server";
import { getRequestUser, hasRole } from "@/lib/auth";
import { genToken, getDb, logAudit } from "@/lib/db";
import { queryCosts } from "@/lib/cost-engine";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM budgets WHERE workspace_token = ? ORDER BY created_at DESC")
    .all(ws) as Array<Record<string, unknown>>;

  const budgets = rows.map((b) => {
    const periods = JSON.parse((b.periods_json as string) || "[]") as Array<{
      start_at: string;
      end_at: string;
      amount: string;
    }>;
    let rptFilter = "";
    if (b.cost_report_token) {
      const rpt = db
        .prepare("SELECT filter FROM cost_reports WHERE token = ?")
        .get(b.cost_report_token as string) as { filter: string } | undefined;
      if (rpt) rptFilter = rpt.filter;
    }

    const performance = periods.map((p) => {
      const res = queryCosts({
        workspaceToken: ws,
        filter: rptFilter,
        groupings: [],
        startDate: p.start_at,
        endDate: p.end_at,
        dateBin: "cumulative",
      });
      const budgeted = Number(p.amount);
      const actual = res.totalCost;
      return {
        date: p.start_at,
        end_at: p.end_at,
        budgeted,
        actual,
        pct_used: budgeted > 0 ? Number(((actual / budgeted) * 100).toFixed(1)) : 0,
      };
    });

    return {
      token: b.token,
      workspace_token: b.workspace_token,
      name: b.name,
      type: b.type,
      unit: b.unit,
      cost_report_token: b.cost_report_token,
      period_cadence: b.period_cadence,
      periods,
      performance,
      child_budget_tokens: JSON.parse((b.child_budget_tokens_json as string) || "[]"),
      created_at: b.created_at,
    };
  });

  const budget_alerts = db
    .prepare("SELECT * FROM budget_alerts WHERE workspace_token = ?")
    .all(ws);

  return jsonOk({ budgets, budget_alerts });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const user = getRequestUser(req);
  if (!hasRole(user, "FinOps Manager")) return jsonErr(`Forbidden for role '${user.role}'`, 403);
  const body = (await req.json()) as {
    name?: string;
    type?: string;
    cost_report_token?: string;
    period_cadence?: string;
    periods?: Array<{ start_at: string; end_at: string; amount: string }>;
  };
  if (!body.name?.trim()) return jsonErr("Budget name is required");
  const token = genToken("bdgt");
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO budgets (token, workspace_token, name, type, unit, cost_report_token, period_cadence, periods_json, created_at)
       VALUES (?, ?, ?, ?, 'USD', ?, ?, ?, ?)`
    )
    .run(
      token,
      ws,
      body.name.trim(),
      body.type || "cost",
      body.cost_report_token ?? null,
      body.period_cadence || "monthly",
      JSON.stringify(
        body.periods ?? [{ start_at: "2026-12-01", end_at: "2026-12-31", amount: "250000" }]
      ),
      now
    );
  logAudit(ws, "create", "Budget", token, `Created Budget '${body.name.trim()}'`);
  return jsonOk(getDb().prepare("SELECT * FROM budgets WHERE token = ?").get(token), 201);
}

export async function DELETE(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const token = new URL(req.url).searchParams.get("token");
  if (!token) return jsonErr("token is required");
  getDb().prepare("DELETE FROM budgets WHERE token = ?").run(token);
  logAudit(ws, "delete", "Budget", token, `Deleted Budget '${token}'`);
  return jsonOk({ deleted: true, token });
}
