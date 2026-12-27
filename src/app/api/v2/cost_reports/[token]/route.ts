import { NextRequest } from "next/server";
import { getDb, logAudit } from "@/lib/db";
import { forecastCosts, queryCosts } from "@/lib/cost-engine";
import { jsonErr, jsonOk } from "@/lib/domain-helpers";
import { ensureSeeded } from "@/lib/seed";
import { validateVql } from "@/lib/vql";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  ensureSeeded();
  const { token } = await context.params;
  const db = getDb();
  const row = db.prepare("SELECT * FROM cost_reports WHERE token = ?").get(token) as
    | Record<string, unknown>
    | undefined;
  if (!row) return jsonErr("CostReport not found", 404);

  const url = new URL(req.url);
  const filterOverride = url.searchParams.get("filter");
  const groupingsOverride = url.searchParams.get("groupings");
  const dateIntervalOverride = url.searchParams.get("date_interval");
  const dateBinOverride = url.searchParams.get("date_bin");
  const startDateOverride = url.searchParams.get("start_date");
  const endDateOverride = url.searchParams.get("end_date");

  const filter = filterOverride !== null ? filterOverride : (row.filter as string);
  const groupings = (
    groupingsOverride !== null ? groupingsOverride : (row.groupings as string)
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const dateInterval = dateIntervalOverride || (row.date_interval as string);
  const dateBin = dateBinOverride || (row.date_bin as string);
  const startDate = startDateOverride !== null ? startDateOverride : (row.start_date as string | null);
  const endDate = endDateOverride !== null ? endDateOverride : (row.end_date as string | null);
  const settings = JSON.parse((row.settings_json as string) || "{}");
  const savedFilterTokens = JSON.parse((row.saved_filter_tokens_json as string) || "[]");

  const query = queryCosts({
    workspaceToken: row.workspace_token as string,
    filter,
    savedFilterTokens,
    groupings,
    dateInterval,
    startDate,
    endDate,
    dateBin,
    settings,
  });

  const forecasts = forecastCosts(query.timeline, 6);
  const anomalies = db
    .prepare(
      "SELECT * FROM anomaly_alerts WHERE workspace_token = ? ORDER BY alerted_at DESC"
    )
    .all(row.workspace_token as string);
  const annotations = db
    .prepare("SELECT * FROM annotations WHERE workspace_token = ?")
    .all(row.workspace_token as string);

  return jsonOk({
    token: row.token,
    workspace_token: row.workspace_token,
    folder_token: row.folder_token,
    title: row.title,
    filter,
    groupings: groupings.join(","),
    settings,
    chart_type: row.chart_type,
    date_bin: dateBin,
    date_interval: dateInterval,
    start_date: startDate,
    end_date: endDate,
    saved_filter_tokens: savedFilterTokens,
    business_metric_tokens_with_metadata: JSON.parse((row.business_metric_tokens_json as string) || "[]"),
    is_default: Boolean(row.is_default),
    created_at: row.created_at,
    query,
    forecasts,
    anomalies,
    annotations,
  });
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  ensureSeeded();
  const { token } = await context.params;
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM cost_reports WHERE token = ?")
    .get(token) as Record<string, unknown> | undefined;
  if (!existing) return jsonErr("CostReport not found", 404);

  const body = (await req.json()) as Record<string, unknown>;
  if (typeof body.filter === "string") {
    const check = validateVql(body.filter);
    if (!check.valid) return jsonErr(`Invalid VQL: ${check.error}`);
  }

  db.prepare(
    `UPDATE cost_reports
     SET title = ?, filter = ?, groupings = ?, settings_json = ?, chart_type = ?,
         date_bin = ?, date_interval = ?, start_date = ?, end_date = ?, saved_filter_tokens_json = ?
     WHERE token = ?`
  ).run(
    (body.title as string) ?? String(existing.title),
    body.filter !== undefined ? (body.filter as string) : String(existing.filter ?? ""),
    body.groupings !== undefined ? (body.groupings as string) : String(existing.groupings ?? ""),
    body.settings ? JSON.stringify(body.settings) : String(existing.settings_json),
    (body.chart_type as string) ?? String(existing.chart_type),
    (body.date_bin as string) ?? String(existing.date_bin),
    (body.date_interval as string) ?? String(existing.date_interval),
    body.start_date !== undefined ? (body.start_date as string | null) : ((existing.start_date as string | null) ?? null),
    body.end_date !== undefined ? (body.end_date as string | null) : ((existing.end_date as string | null) ?? null),
    body.saved_filter_tokens ? JSON.stringify(body.saved_filter_tokens) : String(existing.saved_filter_tokens_json),
    token
  );

  logAudit(existing.workspace_token as string, "update", "CostReport", token, `Updated Cost Report '${(body.title as string) ?? existing.title}'`);
  return jsonOk(db.prepare("SELECT * FROM cost_reports WHERE token = ?").get(token));
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  ensureSeeded();
  const { token } = await context.params;
  const db = getDb();
  const existing = db
    .prepare("SELECT workspace_token, title, is_default FROM cost_reports WHERE token = ?")
    .get(token) as { workspace_token: string; title: string; is_default: number } | undefined;
  if (!existing) return jsonErr("CostReport not found", 404);
  if (existing.is_default) return jsonErr("Cannot delete default All Resources report");
  db.prepare("DELETE FROM cost_reports WHERE token = ?").run(token);
  logAudit(existing.workspace_token, "delete", "CostReport", token, `Deleted Cost Report '${existing.title}'`);
  return jsonOk({ deleted: true, token });
}
