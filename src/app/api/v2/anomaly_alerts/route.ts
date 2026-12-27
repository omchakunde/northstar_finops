import { NextRequest } from "next/server";
import { getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const rows = getDb()
    .prepare("SELECT * FROM anomaly_alerts WHERE workspace_token = ? ORDER BY alerted_at DESC")
    .all(ws) as Array<Record<string, unknown>>;
  return jsonOk({
    anomaly_alerts: rows.map((r) => ({
      ...r,
      amount: Number(r.amount).toFixed(2),
      previous_amount: Number(r.previous_amount).toFixed(2),
      seven_day_average: Number(r.seven_day_average).toFixed(2),
      resources: JSON.parse((r.resources_json as string) || "[]"),
      resource_tokens: JSON.parse((r.resource_tokens_json as string) || "[]"),
    })),
  });
}

export async function PUT(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as { token?: string; status?: string; feedback?: string };
  if (!body.token) return jsonErr("Anomaly alert token is required");
  const db = getDb();
  const existing = db.prepare("SELECT * FROM anomaly_alerts WHERE token = ?").get(body.token);
  if (!existing) return jsonErr("AnomalyAlert not found", 404);
  db.prepare("UPDATE anomaly_alerts SET status = ?, feedback = ? WHERE token = ?").run(
    body.status || "resolved",
    body.feedback ?? "",
    body.token
  );
  logAudit(ws, "update", "AnomalyAlert", body.token, `Marked anomaly ${body.token} as ${body.status || "resolved"}`);
  return jsonOk(db.prepare("SELECT * FROM anomaly_alerts WHERE token = ?").get(body.token));
}
