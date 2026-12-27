import { genToken, getDb, logAudit } from "./db";
import { parseCsv } from "./domain-helpers";

export async function dispatchWebhookAlert(
  workspaceToken: string,
  title: string,
  message: string,
  severity: "info" | "warning" | "critical" = "warning"
): Promise<{ sent: number; results: Array<{ name: string; ok: boolean; status: number | string }> }> {
  const db = getDb();
  const hooks = db
    .prepare("SELECT * FROM webhook_configs WHERE workspace_token = ? AND enabled = 1")
    .all(workspaceToken) as Array<{
    token: string;
    name: string;
    channel_type: string;
    webhook_url: string;
  }>;

  const results: Array<{ name: string; ok: boolean; status: number | string }> = [];
  const now = new Date().toISOString();

  for (const h of hooks) {
    try {
      const payload =
        h.channel_type === "teams"
          ? { title: `[Northstar] ${title}`, text: message }
          : {
              text: `*Northstar ${severity.toUpperCase()}: ${title}*\n${message}`,
              title,
              severity,
              source: "northstar",
              timestamp: now,
            };

      const res = await fetch(h.webhook_url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
      });

      db.prepare("UPDATE webhook_configs SET last_status = ?, last_tested_at = ? WHERE token = ?").run(
        res.ok ? `ok:${res.status}` : `err:${res.status}`,
        now,
        h.token
      );
      results.push({ name: h.name, ok: res.ok, status: res.status });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      db.prepare("UPDATE webhook_configs SET last_status = ?, last_tested_at = ? WHERE token = ?").run(
        `err:${msg.slice(0, 40)}`,
        now,
        h.token
      );
      results.push({ name: h.name, ok: false, status: msg });
    }
  }

  return { sent: results.filter((r) => r.ok).length, results };
}

export async function syncExternalProvider(
  workspaceToken: string,
  credToken: string
): Promise<{ ok: boolean; rowsImported: number; detail: string }> {
  const db = getDb();
  const cred = db
    .prepare("SELECT * FROM provider_credentials WHERE token = ? AND workspace_token = ?")
    .get(credToken, workspaceToken) as
    | {
        token: string;
        provider: string;
        label: string;
        endpoint_url: string;
        api_key_encrypted: string;
      }
    | undefined;

  if (!cred) {
    return { ok: false, rowsImported: 0, detail: "Credential record not found" };
  }

  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  let rowsImported = 0;

  try {
    // 1. Live OpenAI Organizations Costs API (if user provided an OpenAI Admin key)
    if (cred.provider === "open_ai" && cred.api_key_encrypted) {
      const startTime = Math.floor(Date.now() / 1000) - 7 * 86400;
      const url =
        cred.endpoint_url ||
        `https://api.openai.com/v1/organization/costs?start_time=${startTime}&limit=7`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${cred.api_key_encrypted}` },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`OpenAI API ${res.status}: ${txt.slice(0, 140)}`);
      }
      const data = (await res.json()) as {
        data?: Array<{
          start_time?: number;
          results?: Array<{ amount?: { value?: number; currency?: string }; line_item?: string }>;
        }>;
      };
      const insert = db.prepare(
        `INSERT INTO cost_records (workspace_token, integration_token, accrued_at, amount, currency, usage_amount, usage_unit, provider, billing_account_id, account_id, service, region, resource_id, resource_name, cost_category, cost_subcategory, charge_type, tags_json)
         VALUES (?, ?, ?, ?, ?, 1, 'Tokens', 'open_ai', ?, ?, ?, 'global', ?, ?, 'AI & ML', 'LLM Tokens', 'Usage', ?)`
      );
      for (const bucket of data.data ?? []) {
        const dt = bucket.start_time
          ? new Date(bucket.start_time * 1000).toISOString().slice(0, 10)
          : today;
        for (const r of bucket.results ?? []) {
          const val = Number(r.amount?.value ?? 0);
          if (val <= 0) continue;
          const item = r.line_item || "OpenAI API";
          insert.run(
            workspaceToken,
            cred.token,
            dt,
            val,
            (r.amount?.currency || "usd").toUpperCase(),
            cred.label,
            cred.label,
            item,
            `openai:${item}`,
            item,
            JSON.stringify({ source: "live_openai_sync" })
          );
          rowsImported++;
        }
      }
    } else if (cred.endpoint_url && cred.endpoint_url.startsWith("http")) {
      // 2. Live Remote FOCUS / CUR CSV or JSON endpoint
      const headers: Record<string, string> = {};
      if (cred.api_key_encrypted) headers.Authorization = `Bearer ${cred.api_key_encrypted}`;
      const res = await fetch(cred.endpoint_url, { headers, signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`Endpoint returned HTTP ${res.status}`);
      const text = await res.text();
      const parsed = parseCsv(text);
      const insert = db.prepare(
        `INSERT INTO cost_records (workspace_token, integration_token, accrued_at, amount, currency, usage_amount, usage_unit, provider, billing_account_id, account_id, service, region, resource_id, resource_name, cost_category, cost_subcategory, charge_type, tags_json)
         VALUES (?, ?, ?, ?, 'USD', 1, 'Units', ?, ?, ?, ?, ?, ?, ?, 'Cloud', ?, 'Usage', '{}')`
      );
      for (const row of parsed) {
        const amt = Number(row.amount || row.billedcost || row.cost || 0);
        if (!Number.isFinite(amt)) continue;
        const svc = row.service || row.servicename || "Remote Sync Service";
        insert.run(
          workspaceToken,
          cred.token,
          (row.accrued_at || row.date || today).slice(0, 10),
          amt,
          row.provider || cred.provider,
          cred.label,
          row.account_id || cred.label,
          svc,
          row.region || "us-east-1",
          row.resource_id || `${cred.provider}:${svc}`,
          row.resource_name || svc,
          svc
        );
        rowsImported++;
      }
    } else {
      throw new Error("Provide a valid API key or remote CSV/JSON endpoint URL to run live sync.");
    }

    db.prepare(
      `UPDATE provider_credentials SET last_sync_at = ?, last_sync_status = 'synced', last_rows_imported = ? WHERE token = ?`
    ).run(now, rowsImported, cred.token);
    logAudit(workspaceToken, "sync", "ProviderCredential", cred.token, `Synced ${rowsImported} rows from ${cred.label}`);
    return { ok: true, rowsImported, detail: `Synced ${rowsImported} live rows` };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    db.prepare(
      `UPDATE provider_credentials SET last_sync_at = ?, last_sync_status = ? WHERE token = ?`
    ).run(now, `error: ${detail.slice(0, 80)}`, cred.token);
    return { ok: false, rowsImported: 0, detail };
  }
}

export async function queryOptionalExternalLlm(
  prompt: string,
  contextSummary: string
): Promise<string | null> {
  const db = getDb();
  const providerRow = db
    .prepare("SELECT value FROM platform_settings WHERE key = 'llm_provider'")
    .get() as { value: string } | undefined;
  const keyRow = db
    .prepare("SELECT value FROM platform_settings WHERE key = 'llm_api_key'")
    .get() as { value: string } | undefined;

  if (!keyRow?.value?.trim()) return null;
  const provider = providerRow?.value || "openai";
  const apiKey = keyRow.value.trim();

  try {
    if (provider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 600,
          system:
            "You are the Northstar FinOps Agent. Answer concisely using ONLY the supplied workspace cost facts.",
          messages: [
            {
              role: "user",
              content: `Workspace telemetry:\n${contextSummary}\n\nQuestion: ${prompt}`,
            },
          ],
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) return null;
      const d = (await res.json()) as { content?: Array<{ text?: string }> };
      return d.content?.[0]?.text || null;
    }

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "You are the Northstar FinOps Agent. Answer concisely using ONLY the supplied workspace cost facts.",
          },
          {
            role: "user",
            content: `Workspace telemetry:\n${contextSummary}\n\nQuestion: ${prompt}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const d = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return d.choices?.[0]?.message?.content || null;
  } catch {
    return null;
  }
}

export function ensureExtraSeedData(workspaceToken: string): void {
  const db = getDb();
  const lockCnt = (
    db.prepare("SELECT COUNT(*) AS c FROM data_import_locks").get() as { c: number }
  ).c;
  if (lockCnt === 0) {
    const now = "2026-12-20T12:00:00Z";
    db.prepare(
      `INSERT INTO data_import_locks (token, workspace_token, integration_token, locked_until, reason, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'locked', ?)`
    ).run("dt_imprt_lck_01", workspaceToken, "intgrtn_aws_prod", "2026-11-30", "Closed November accounting period", now);

    db.prepare(
      `INSERT INTO enrichment_sources (token, workspace_token, title, source_type, status, records_enriched, last_synced_at, created_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?, ?)`
    ).run("enrch_src_01", workspaceToken, "LiteLLM & OpenAI Broadcast Enrichment", "litellm", 18420, now, now);

    db.prepare(
      `INSERT INTO report_notifications (token, workspace_token, title, cost_report_token, frequency, change, recipient_channels_json, created_at)
       VALUES (?, ?, ?, ?, 'weekly', 'percent', ?, ?)`
    ).run("rprt_ntfctn_01", workspaceToken, "Weekly Executive Cloud Spend Digest", "rprt_all_resources01", JSON.stringify(["#finops-exec"]), now);

    db.prepare(
      `INSERT INTO dashboard_notifications (token, workspace_token, dashboard_token, frequency, recipient_channels_json, created_at)
       VALUES (?, ?, ?, 'weekly', ?, ?)`
    ).run("dshbrd_ntfctn_01", workspaceToken, "dshbrd_exec_01", JSON.stringify(["#cloud-finops"]), now);

    db.prepare(
      `INSERT INTO recommendation_views (token, workspace_token, title, providers_json, regions_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run("rcmndtn_vw_01", workspaceToken, "High-Impact AWS GPU & Storage", JSON.stringify(["aws"]), JSON.stringify(["us-east-1", "us-west-2"]), now);

    db.prepare(
      `INSERT INTO sso_connections (token, managed_account_token, provider_type, idp_metadata_url, entity_id, sso_url, status, created_at, updated_at)
       VALUES (?, ?, 'saml', ?, ?, ?, 'configured', ?, ?)`
    ).run(
      "sso_conn_01",
      "mngd_accnt_01",
      "https://idp.northwind.example/app/northstar/sso/metadata",
      "urn:northstar:northwind",
      "https://idp.northwind.example/sso/saml",
      now,
      now
    );

    db.prepare(
      `INSERT INTO access_grants (token, resource_token, team_token, access, created_at)
       VALUES (?, ?, ?, 'allowed', ?)`
    ).run(genToken("acs_grnt"), "rprt_all_resources01", "team_platform01", now);
  }
}
