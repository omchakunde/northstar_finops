import { NextRequest } from "next/server";
import { genToken, getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const annotations = getDb()
    .prepare("SELECT * FROM annotations WHERE workspace_token = ? ORDER BY date DESC")
    .all(ws);
  return jsonOk({ annotations });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as {
    title?: string;
    date?: string;
    description?: string;
    report_tokens?: string[];
  };
  if (!body.title?.trim() || !body.date) return jsonErr("Title and date are required");
  const token = genToken("anttn");
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO annotations (token, workspace_token, report_tokens_json, date, title, description, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(token, ws, JSON.stringify(body.report_tokens ?? []), body.date.slice(0, 10), body.title.trim(), body.description || "", now);
  logAudit(ws, "create", "Annotation", token, `Created Annotation '${body.title.trim()}' on ${body.date}`);
  return jsonOk(getDb().prepare("SELECT * FROM annotations WHERE token = ?").get(token), 201);
}
