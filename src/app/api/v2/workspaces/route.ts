import { NextRequest } from "next/server";
import { genToken, getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk } from "@/lib/domain-helpers";
import { ensureSeeded } from "@/lib/seed";

export async function GET() {
  ensureSeeded();
  const rows = getDb()
    .prepare("SELECT * FROM workspaces ORDER BY created_at ASC")
    .all() as Array<Record<string, unknown>>;
  return jsonOk({
    workspaces: rows.map((w) => ({
      ...w,
      enable_currency_conversion: Boolean(w.enable_currency_conversion),
      include_current_day_costs: Boolean(w.include_current_day_costs),
    })),
  });
}

export async function POST(req: NextRequest) {
  ensureSeeded();
  const body = (await req.json()) as {
    name?: string;
    currency?: string;
    enable_currency_conversion?: boolean;
    include_current_day_costs?: boolean;
  };
  if (!body.name?.trim()) return jsonErr("Workspace name is required");
  const db = getDb();
  const token = genToken("wrkspc");
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO workspaces (token, name, currency, enable_currency_conversion, include_current_day_costs, exchange_rate_date, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    token,
    body.name.trim(),
    body.currency || "USD",
    body.enable_currency_conversion === false ? 0 : 1,
    body.include_current_day_costs === false ? 0 : 1,
    now.slice(0, 10),
    now
  );
  // Create default All Resources report for new workspace
  const rptTok = genToken("rprt");
  db.prepare(
    `INSERT INTO cost_reports (token, workspace_token, title, filter, groupings, chart_type, date_bin, date_interval, is_default, created_at)
     VALUES (?, ?, 'All Resources', '', 'provider,service', 'bar', 'month', 'last_3_months', 1, ?)`
  ).run(rptTok, token, now);
  logAudit(token, "create", "Workspace", token, `Created workspace '${body.name.trim()}'`);
  return jsonOk(db.prepare("SELECT * FROM workspaces WHERE token = ?").get(token), 201);
}
