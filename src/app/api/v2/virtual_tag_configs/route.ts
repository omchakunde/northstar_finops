import { NextRequest } from "next/server";
import { getRequestUser, hasRole } from "@/lib/auth";
import { genToken, getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";
import { validateVql } from "@/lib/vql";

function hydrateVTag(r: Record<string, unknown>) {
  return {
    token: r.token,
    workspace_token: r.workspace_token,
    key: r.key,
    overridable: Boolean(r.overridable),
    hidden: Boolean(r.hidden),
    preferred: Boolean(r.preferred),
    backfill_until: r.backfill_until,
    collapsed_tag_keys: JSON.parse((r.collapsed_tag_keys_json as string) || "[]"),
    values: JSON.parse((r.values_json as string) || "[]"),
    status: r.status,
    created_by_token: r.created_by_token,
    created_at: r.created_at,
  };
}

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const rows = getDb()
    .prepare("SELECT * FROM virtual_tag_configs WHERE workspace_token = ? ORDER BY created_at DESC")
    .all(ws) as Array<Record<string, unknown>>;
  return jsonOk({ virtual_tag_configs: rows.map(hydrateVTag) });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const user = getRequestUser(req);
  if (!hasRole(user, "FinOps Manager")) return jsonErr(`Forbidden for role '${user.role}'`, 403);
  const body = (await req.json()) as {
    key?: string;
    overridable?: boolean;
    preferred?: boolean;
    backfill_until?: string;
    collapsed_tag_keys?: string[];
    values?: Array<{ name: string; filter?: string; percentages?: Array<{ value: string; pct: number }> }>;
  };
  if (!body.key?.trim()) return jsonErr("Virtual Tag key is required");

  const values = (body.values ?? []).map((v) => {
    const check = validateVql(v.filter);
    if (!check.valid) throw new Error(`Invalid VQL in value '${v.name}': ${check.error}`);
    return { token: genToken("vtv"), ...v };
  });

  const token = genToken("vtag");
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO virtual_tag_configs (
        token, workspace_token, key, overridable, hidden, preferred, backfill_until,
        collapsed_tag_keys_json, values_json, status, created_at
      ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, 'completed', ?)`
    )
    .run(
      token,
      ws,
      body.key.trim(),
      body.overridable ? 1 : 0,
      body.preferred ? 1 : 0,
      body.backfill_until || "2026-01-01",
      JSON.stringify(body.collapsed_tag_keys ?? []),
      JSON.stringify(values),
      now
    );

  logAudit(ws, "create", "VirtualTagConfig", token, `Created Virtual Tag '${body.key.trim()}'`);
  return jsonOk(
    hydrateVTag(getDb().prepare("SELECT * FROM virtual_tag_configs WHERE token = ?").get(token) as Record<string, unknown>),
    201
  );
}

export async function DELETE(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const token = new URL(req.url).searchParams.get("token");
  if (!token) return jsonErr("token is required");
  getDb().prepare("DELETE FROM virtual_tag_configs WHERE token = ?").run(token);
  logAudit(ws, "delete", "VirtualTagConfig", token, `Deleted Virtual Tag '${token}'`);
  return jsonOk({ deleted: true, token });
}
