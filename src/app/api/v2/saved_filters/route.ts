import { NextRequest } from "next/server";
import { genToken, getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";
import { validateVql } from "@/lib/vql";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const saved_filters = getDb()
    .prepare("SELECT * FROM saved_filters WHERE workspace_token = ? ORDER BY created_at DESC")
    .all(ws);
  return jsonOk({ saved_filters });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as { title?: string; filter?: string };
  if (!body.title?.trim()) return jsonErr("Title is required");
  const check = validateVql(body.filter);
  if (!check.valid) return jsonErr(`Invalid VQL: ${check.error}`);
  const token = genToken("svd_fltr");
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO saved_filters (token, workspace_token, title, filter, created_at) VALUES (?, ?, ?, ?, ?)`
    )
    .run(token, ws, body.title.trim(), body.filter ?? "", now);
  logAudit(ws, "create", "SavedFilter", token, `Created Saved Filter '${body.title.trim()}'`);
  return jsonOk(getDb().prepare("SELECT * FROM saved_filters WHERE token = ?").get(token), 201);
}

export async function DELETE(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const token = new URL(req.url).searchParams.get("token");
  if (!token) return jsonErr("token is required");
  getDb().prepare("DELETE FROM saved_filters WHERE token = ?").run(token);
  logAudit(ws, "delete", "SavedFilter", token, `Deleted Saved Filter '${token}'`);
  return jsonOk({ deleted: true, token });
}
