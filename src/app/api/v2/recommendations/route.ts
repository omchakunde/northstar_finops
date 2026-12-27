import { NextRequest } from "next/server";
import { getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const rows = getDb()
    .prepare(
      "SELECT * FROM recommendations WHERE workspace_token = ? ORDER BY potential_savings DESC"
    )
    .all(ws) as Array<Record<string, unknown>>;
  return jsonOk({
    recommendations: rows.map((r) => ({
      ...r,
      potential_savings: Number(r.potential_savings).toFixed(2),
      resources: JSON.parse((r.resources_json as string) || "[]"),
    })),
  });
}

export async function PUT(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as { token?: string; status?: string };
  if (!body.token) return jsonErr("Recommendation token is required");
  const db = getDb();
  const existing = db.prepare("SELECT * FROM recommendations WHERE token = ?").get(body.token);
  if (!existing) return jsonErr("Recommendation not found", 404);
  const nextStatus = body.status || "applied";
  db.prepare("UPDATE recommendations SET status = ? WHERE token = ?").run(nextStatus, body.token);
  logAudit(ws, "update", "Recommendation", body.token, `Updated recommendation ${body.token} status to '${nextStatus}'`);
  return jsonOk(db.prepare("SELECT * FROM recommendations WHERE token = ?").get(body.token));
}
