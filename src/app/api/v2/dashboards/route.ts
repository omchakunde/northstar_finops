import { NextRequest } from "next/server";
import { genToken, getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

function hydrateDashboard(d: Record<string, unknown>) {
  return {
    token: d.token,
    workspace_token: d.workspace_token,
    folder_token: d.folder_token,
    title: d.title,
    date_bin: d.date_bin,
    date_interval: d.date_interval,
    start_date: d.start_date,
    end_date: d.end_date,
    saved_filter_tokens: JSON.parse((d.saved_filter_tokens_json as string) || "[]"),
    widgets: JSON.parse((d.widgets_json as string) || "[]"),
    created_at: d.created_at,
    updated_at: d.updated_at,
  };
}

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const rows = getDb()
    .prepare("SELECT * FROM dashboards WHERE workspace_token = ? ORDER BY created_at ASC")
    .all(ws) as Array<Record<string, unknown>>;
  return jsonOk({ dashboards: rows.map(hydrateDashboard) });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as {
    title?: string;
    workspace_token?: string;
    date_bin?: string;
    date_interval?: string;
    widgets?: Array<Record<string, unknown>>;
  };
  if (!body.title?.trim()) return jsonErr("Title is required");
  const targetWs = body.workspace_token || ws;
  const token = genToken("dshbrd");
  const now = new Date().toISOString();
  const widgets = (body.widgets ?? []).map((w) => ({
    token: w.token || genToken("wdgt"),
    ...w,
  }));
  getDb()
    .prepare(
      `INSERT INTO dashboards (token, workspace_token, title, date_bin, date_interval, widgets_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      token,
      targetWs,
      body.title.trim(),
      body.date_bin ?? "month",
      body.date_interval ?? "last_3_months",
      JSON.stringify(widgets),
      now,
      now
    );
  logAudit(targetWs, "create", "Dashboard", token, `Created Dashboard '${body.title.trim()}'`);
  return jsonOk(
    hydrateDashboard(getDb().prepare("SELECT * FROM dashboards WHERE token = ?").get(token) as Record<string, unknown>),
    201
  );
}

export async function PUT(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as {
    token?: string;
    title?: string;
    date_bin?: string;
    date_interval?: string;
    widgets?: Array<Record<string, unknown>>;
  };
  if (!body.token) return jsonErr("Dashboard token is required");
  const db = getDb();
  const existing = db.prepare("SELECT * FROM dashboards WHERE token = ?").get(body.token) as Record<string, unknown> | undefined;
  if (!existing) return jsonErr("Dashboard not found", 404);
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE dashboards SET title = ?, date_bin = ?, date_interval = ?, widgets_json = ?, updated_at = ? WHERE token = ?`
  ).run(
    body.title ?? String(existing.title),
    body.date_bin ?? String(existing.date_bin),
    body.date_interval ?? String(existing.date_interval),
    body.widgets ? JSON.stringify(body.widgets) : String(existing.widgets_json),
    now,
    body.token
  );
  logAudit(ws, "update", "Dashboard", body.token, `Updated Dashboard '${body.title ?? existing.title}'`);
  return jsonOk(hydrateDashboard(db.prepare("SELECT * FROM dashboards WHERE token = ?").get(body.token) as Record<string, unknown>));
}
