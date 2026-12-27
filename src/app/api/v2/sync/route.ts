import { NextRequest } from "next/server";
import { getRequestUser, hasRole } from "@/lib/auth";
import {
  dispatchWebhookAlert,
  ensureExtraSeedData,
  syncExternalProvider,
} from "@/lib/cloud-sync";
import { genToken, getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  ensureExtraSeedData(ws);
  const db = getDb();

  const credentials = (
    db
      .prepare("SELECT token, workspace_token, provider, label, endpoint_url, last_sync_at, last_sync_status, last_rows_imported, created_at FROM provider_credentials WHERE workspace_token = ? ORDER BY created_at DESC")
      .all(ws) as Array<Record<string, unknown>>
  ).map((c) => ({ ...c, has_api_key: true }));

  const webhooks = db
    .prepare("SELECT * FROM webhook_configs WHERE workspace_token = ? ORDER BY created_at DESC")
    .all(ws);

  const sso_connections = db.prepare("SELECT * FROM sso_connections ORDER BY created_at DESC").all();

  const llmProvider = (
    db.prepare("SELECT value FROM platform_settings WHERE key = 'llm_provider'").get() as
      | { value: string }
      | undefined
  )?.value || "local";
  const hasLlmKey = Boolean(
    (
      db.prepare("SELECT value FROM platform_settings WHERE key = 'llm_api_key'").get() as
        | { value: string }
        | undefined
    )?.value
  );

  return jsonOk({
    credentials,
    webhooks,
    sso_connections,
    llm: { provider: llmProvider, configured: hasLlmKey },
  });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  ensureExtraSeedData(ws);
  const user = getRequestUser(req);
  if (!hasRole(user, "Editor")) {
    return jsonErr(`Forbidden: role '${user.role}' cannot modify sync/webhook configuration`, 403);
  }

  const body = (await req.json()) as {
    kind:
      | "add_credential"
      | "run_sync"
      | "add_webhook"
      | "test_webhook"
      | "save_sso"
      | "save_llm";
    payload?: Record<string, unknown>;
  };

  const db = getDb();
  const p = body.payload ?? {};
  const now = new Date().toISOString();

  switch (body.kind) {
    case "add_credential": {
      const token = genToken("crd");
      db.prepare(
        `INSERT INTO provider_credentials (token, workspace_token, provider, label, endpoint_url, api_key_encrypted, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        token,
        ws,
        String(p.provider || "open_ai"),
        String(p.label || "Live Provider Feed"),
        String(p.endpoint_url || ""),
        String(p.api_key || ""),
        now
      );
      logAudit(ws, "create", "ProviderCredential", token, `Configured live sync for ${p.provider}`, {}, user.email);
      return jsonOk({ token }, 201);
    }
    case "run_sync": {
      const result = await syncExternalProvider(ws, String(p.token || ""));
      return jsonOk(result, result.ok ? 200 : 400);
    }
    case "add_webhook": {
      const token = genToken("wbhk");
      const url = String(p.webhook_url || "").trim();
      if (!url.startsWith("http")) return jsonErr("Webhook URL must start with http:// or https://");
      db.prepare(
        `INSERT INTO webhook_configs (token, workspace_token, name, channel_type, webhook_url, enabled, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)`
      ).run(token, ws, String(p.name || "FinOps Alert Channel"), String(p.channel_type || "slack"), url, now);
      logAudit(ws, "create", "WebhookConfig", token, `Added ${p.channel_type || "slack"} webhook '${p.name}'`, {}, user.email);
      return jsonOk(db.prepare("SELECT * FROM webhook_configs WHERE token = ?").get(token), 201);
    }
    case "test_webhook": {
      const res = await dispatchWebhookAlert(
        ws,
        String(p.title || "Northstar Cost Alert Test"),
        String(p.message || "Test notification from your local Northstar FinOps workspace."),
        "info"
      );
      return jsonOk(res);
    }
    case "save_sso": {
      const token = genToken("sso_conn");
      const acct = String(p.managed_account_token || "mngd_accnt_01");
      db.prepare(
        `INSERT INTO sso_connections (token, managed_account_token, provider_type, idp_metadata_url, entity_id, sso_url, certificate_fingerprint, status, created_at, updated_at)
         VALUES (?, ?, 'saml', ?, ?, ?, ?, 'configured', ?, ?)`
      ).run(
        token,
        acct,
        String(p.idp_metadata_url || ""),
        String(p.entity_id || "urn:northstar:sso"),
        String(p.sso_url || ""),
        String(p.certificate_fingerprint || ""),
        now,
        now
      );
      logAudit(ws, "create", "SsoConnection", token, `Configured SAML SSO for ${acct}`, {}, user.email);
      return jsonOk(db.prepare("SELECT * FROM sso_connections WHERE token = ?").get(token), 201);
    }
    case "save_llm": {
      db.prepare(
        `INSERT INTO platform_settings (key, value, updated_at) VALUES ('llm_provider', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      ).run(String(p.provider || "local"), now);
      if (typeof p.api_key === "string") {
        db.prepare(
          `INSERT INTO platform_settings (key, value, updated_at) VALUES ('llm_api_key', ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
        ).run(p.api_key.trim(), now);
      }
      logAudit(ws, "update", "PlatformSetting", "llm", `Updated external LLM mode to '${p.provider}'`, {}, user.email);
      return jsonOk({ ok: true, provider: p.provider || "local" });
    }
    default:
      return jsonErr("Unknown sync kind");
  }
}
