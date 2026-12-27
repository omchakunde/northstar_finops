import { NextRequest } from "next/server";
import { genToken, getDb, logAudit } from "@/lib/db";
import { generateCanvasFromPrompt } from "@/lib/canvas-engine";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

function hydrateCanvas(c: Record<string, unknown>, ws: string) {
  let data = JSON.parse((c.data_json as string) || '{"columns":[],"rows":[]}');
  if (!data.rows || data.rows.length === 0) {
    data = generateCanvasFromPrompt(ws, c.prompt as string);
  }
  return {
    token: c.token,
    workspace_token: c.workspace_token,
    title: c.title,
    prompt: c.prompt,
    data,
    status: c.status,
    last_viewed_at: c.last_viewed_at,
    created_at: c.created_at,
    updated_at: c.updated_at,
  };
}

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const rows = getDb()
    .prepare("SELECT * FROM canvases WHERE workspace_token = ? ORDER BY updated_at DESC")
    .all(ws) as Array<Record<string, unknown>>;
  return jsonOk({ canvases: rows.map((c) => hydrateCanvas(c, ws)) });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as {
    title?: string;
    prompt?: string;
    preview_only?: boolean;
  };
  if (!body.prompt?.trim()) return jsonErr("Prompt is required");
  const data = generateCanvasFromPrompt(ws, body.prompt);
  if (body.preview_only) {
    return jsonOk({
      title: body.title || "Untitled Canvas",
      prompt: body.prompt,
      data,
      status: "preview",
    });
  }

  const token = genToken("cnvs");
  const now = new Date().toISOString();
  const title = body.title?.trim() || body.prompt.slice(0, 60);
  getDb()
    .prepare(
      `INSERT INTO canvases (token, workspace_token, title, prompt, data_json, status, last_viewed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`
    )
    .run(token, ws, title, body.prompt.trim(), JSON.stringify(data), now, now, now);
  logAudit(ws, "create", "Canvas", token, `Saved Canvas '${title}'`);
  return jsonOk(
    hydrateCanvas(getDb().prepare("SELECT * FROM canvases WHERE token = ?").get(token) as Record<string, unknown>, ws),
    201
  );
}

export async function PUT(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as { token?: string; title?: string; prompt?: string };
  if (!body.token) return jsonErr("Canvas token is required");
  const db = getDb();
  const existing = db.prepare("SELECT * FROM canvases WHERE token = ?").get(body.token) as Record<string, unknown> | undefined;
  if (!existing) return jsonErr("Canvas not found", 404);
  const prompt = body.prompt ?? (existing.prompt as string);
  const data = generateCanvasFromPrompt(ws, prompt);
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE canvases SET title = ?, prompt = ?, data_json = ?, last_viewed_at = ?, updated_at = ? WHERE token = ?`
  ).run(body.title ?? String(existing.title), prompt, JSON.stringify(data), now, now, body.token);
  logAudit(ws, "update", "Canvas", body.token, `Updated Canvas '${body.title ?? existing.title}'`);
  return jsonOk(hydrateCanvas(db.prepare("SELECT * FROM canvases WHERE token = ?").get(body.token) as Record<string, unknown>, ws));
}

export async function DELETE(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const token = new URL(req.url).searchParams.get("token");
  if (!token) return jsonErr("token is required");
  getDb().prepare("DELETE FROM canvases WHERE token = ?").run(token);
  logAudit(ws, "delete", "Canvas", token, `Deleted Canvas '${token}'`);
  return jsonOk({ deleted: true, token });
}
