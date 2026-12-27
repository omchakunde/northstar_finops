import { NextRequest } from "next/server";
import { genToken, getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const db = getDb();
  const alerts = db
    .prepare("SELECT * FROM cost_alerts WHERE workspace_token = ? ORDER BY created_at DESC")
    .all(ws) as Array<Record<string, unknown>>;
  const events = db
    .prepare("SELECT * FROM cost_alert_events ORDER BY triggered_at DESC LIMIT 50")
    .all();

  return jsonOk({
    cost_alerts: alerts.map((a) => ({
      ...a,
      report_tokens: JSON.parse((a.report_tokens_json as string) || "[]"),
      email_recipients: JSON.parse((a.email_recipients_json as string) || "[]"),
      slack_channels: JSON.parse((a.slack_channels_json as string) || "[]"),
      teams_channels: JSON.parse((a.teams_channels_json as string) || "[]"),
    })),
    events,
  });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as {
    title?: string;
    interval?: string;
    threshold?: number;
    unit_type?: string;
    minimum_threshold?: number;
    report_tokens?: string[];
    email_recipients?: string[];
    slack_channels?: string[];
  };
  if (!body.title?.trim()) return jsonErr("Title is required");
  const token = genToken("cst_alrt");
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO cost_alerts (token, workspace_token, title, interval, threshold, unit_type, minimum_threshold, report_tokens_json, email_recipients_json, slack_channels_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      token,
      ws,
      body.title.trim(),
      body.interval || "day",
      body.threshold ?? 15,
      body.unit_type || "percentage",
      body.minimum_threshold ?? 100,
      JSON.stringify(body.report_tokens ?? []),
      JSON.stringify(body.email_recipients ?? []),
      JSON.stringify(body.slack_channels ?? []),
      now,
      now
    );
  logAudit(ws, "create", "CostAlert", token, `Created Cost Alert '${body.title.trim()}'`);
  return jsonOk(getDb().prepare("SELECT * FROM cost_alerts WHERE token = ?").get(token), 201);
}

export async function DELETE(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const token = new URL(req.url).searchParams.get("token");
  if (!token) return jsonErr("token is required");
  getDb().prepare("DELETE FROM cost_alerts WHERE token = ?").run(token);
  logAudit(ws, "delete", "CostAlert", token, `Deleted Cost Alert '${token}'`);
  return jsonOk({ deleted: true, token });
}
