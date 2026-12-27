import { NextRequest } from "next/server";
import { genToken, getDb, logAudit } from "@/lib/db";
import {
  jsonErr,
  jsonOk,
  resolveWorkspaceToken,
  SUPPORTED_PROVIDERS,
} from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const db = getDb();
  const rows = db.prepare("SELECT * FROM integrations ORDER BY created_at ASC").all() as Array<
    Record<string, unknown>
  >;
  const integrations = rows
    .map((r) => ({
      token: r.token,
      provider: r.provider,
      account_identifier: r.account_identifier,
      account_name: r.account_name,
      status: r.status,
      workspace_tokens: JSON.parse((r.workspace_tokens_json as string) || "[]") as string[],
      enriched_by: JSON.parse((r.enriched_by_json as string) || "[]") as string[],
      last_updated: r.last_updated,
      created_at: r.created_at,
    }))
    .filter((it) => it.workspace_tokens.includes(ws));

  const uploads = db
    .prepare("SELECT * FROM user_costs_uploads ORDER BY created_at DESC LIMIT 25")
    .all();

  return jsonOk({
    integrations,
    uploads,
    supported_providers: SUPPORTED_PROVIDERS,
  });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as {
    provider?: string;
    account_identifier?: string;
    account_name?: string;
    config?: Record<string, unknown>;
  };
  if (!body.provider?.trim()) return jsonErr("Provider is required");
  const token = genToken("intgrtn");
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO integrations (token, provider, account_identifier, account_name, status, workspace_tokens_json, config_json, last_updated, created_at)
       VALUES (?, ?, ?, ?, 'connected', ?, ?, ?, ?)`
    )
    .run(
      token,
      body.provider.trim(),
      body.account_identifier?.trim() || `${body.provider}-${token.slice(-6)}`,
      body.account_name?.trim() || `${body.provider.toUpperCase()} Integration`,
      JSON.stringify([ws]),
      JSON.stringify(body.config ?? {}),
      now,
      now
    );
  logAudit(ws, "create", "Integration", token, `Connected ${body.provider} integration '${body.account_name || token}'`);
  return jsonOk(getDb().prepare("SELECT * FROM integrations WHERE token = ?").get(token), 201);
}

export async function DELETE(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const token = new URL(req.url).searchParams.get("token");
  if (!token) return jsonErr("token is required");
  getDb().prepare("DELETE FROM integrations WHERE token = ?").run(token);
  logAudit(ws, "delete", "Integration", token, `Disconnected integration '${token}'`);
  return jsonOk({ deleted: true, token });
}
