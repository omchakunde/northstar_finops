import { NextRequest } from "next/server";
import ec2Instances from "@/data/ec2-instances.json";
import { getRequestUser, hasRole } from "@/lib/auth";
import { ensureExtraSeedData } from "@/lib/cloud-sync";
import { queryCosts } from "@/lib/cost-engine";
import { genToken, getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk, parseCsv, resolveWorkspaceToken, SUPPORTED_PROVIDERS } from "@/lib/domain-helpers";

async function handleRequest(
  req: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  const ws = resolveWorkspaceToken(req.url);
  ensureExtraSeedData(ws);
  const { slug } = await context.params;
  const method = req.method.toUpperCase();
  const db = getDb();
  const [root, second, third] = slug;
  const user = getRequestUser(req);
  const now = new Date().toISOString();

  const readJson = async () => {
    try {
      return (await req.json()) as Record<string, unknown>;
    } catch {
      return {};
    }
  };

  if (method !== "GET" && !hasRole(user, "Editor")) {
    return jsonErr(`Forbidden: role '${user.role}' cannot execute ${method} /v2/${slug.join("/")}`, 403);
  }

  // 1. Folders
  if (root === "folders") {
    if (method === "GET" && !second) {
      return jsonOk({ folders: db.prepare("SELECT * FROM folders WHERE workspace_token = ?").all(ws) });
    }
    if (method === "GET" && second) {
      const f = db.prepare("SELECT * FROM folders WHERE token = ?").get(second);
      return f ? jsonOk(f) : jsonErr("Folder not found", 404);
    }
    if (method === "POST") {
      const b = await readJson();
      const token = genToken("fldr");
      db.prepare(
        `INSERT INTO folders (token, title, type, parent_folder_token, workspace_token, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(token, String(b.title || "New Folder"), String(b.type || "cost_report"), (b.parent_folder_token as string) || null, ws, now, now);
      logAudit(ws, "create", "Folder", token, `Created folder '${b.title}'`, {}, user.email);
      return jsonOk(db.prepare("SELECT * FROM folders WHERE token = ?").get(token), 201);
    }
    if (method === "DELETE" && second) {
      db.prepare("DELETE FROM folders WHERE token = ?").run(second);
      return jsonOk({ deleted: true, token: second });
    }
  }

  // 2. Custom Calculations
  if (root === "custom_calculations") {
    if (method === "GET" && !second) {
      return jsonOk({ custom_calculations: db.prepare("SELECT * FROM custom_calculations WHERE workspace_token = ?").all(ws) });
    }
    if (method === "POST") {
      const b = await readJson();
      const token = genToken("cstm_clc");
      db.prepare(
        `INSERT INTO custom_calculations (token, workspace_token, title, formula_json, filter, created_at) VALUES (?, ?, ?, ?, ?, ?)`
      ).run(token, ws, String(b.title || "Custom Calculation"), JSON.stringify(b.formula || {}), String(b.filter || ""), now);
      logAudit(ws, "create", "CustomCalculation", token, `Created custom calculation '${b.title}'`, {}, user.email);
      return jsonOk(db.prepare("SELECT * FROM custom_calculations WHERE token = ?").get(token), 201);
    }
    if (method === "DELETE" && second) {
      db.prepare("DELETE FROM custom_calculations WHERE token = ?").run(second);
      return jsonOk({ deleted: true, token: second });
    }
  }

  // 3. Segments
  if (root === "segments") {
    if (method === "GET" && !second) {
      return jsonOk({ segments: db.prepare("SELECT * FROM segments WHERE workspace_token = ?").all(ws) });
    }
    if (method === "POST") {
      const b = await readJson();
      const token = genToken("sgmnt");
      db.prepare(
        `INSERT INTO segments (token, workspace_token, title, description, filter, track_unallocated, priority, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(token, ws, String(b.title || "Segment"), String(b.description || ""), String(b.filter || ""), b.track_unallocated === false ? 0 : 1, Number(b.priority || 100), now);
      logAudit(ws, "create", "Segment", token, `Created Segment '${b.title}'`, {}, user.email);
      return jsonOk(db.prepare("SELECT * FROM segments WHERE token = ?").get(token), 201);
    }
    if (method === "DELETE" && second) {
      db.prepare("DELETE FROM segments WHERE token = ?").run(second);
      return jsonOk({ deleted: true, token: second });
    }
  }

  // 4. Data Import Locks (+ /unlock)
  if (root === "data_import_locks") {
    if (method === "GET" && !second) {
      return jsonOk({ data_import_locks: db.prepare("SELECT * FROM data_import_locks WHERE workspace_token = ? ORDER BY created_at DESC").all(ws) });
    }
    if (method === "POST" && !second) {
      const b = await readJson();
      const token = genToken("dt_imprt_lck");
      db.prepare(
        `INSERT INTO data_import_locks (token, workspace_token, integration_token, locked_until, reason, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'locked', ?)`
      ).run(token, ws, String(b.integration_token || "intgrtn_aws_prod"), String(b.locked_until || "2026-11-30"), String(b.reason || "Period close"), now);
      logAudit(ws, "lock", "DataImportLock", token, `Locked imports until ${b.locked_until || "2026-11-30"}`, {}, user.email);
      return jsonOk(db.prepare("SELECT * FROM data_import_locks WHERE token = ?").get(token), 201);
    }
    if (method === "POST" && second && third === "unlock") {
      db.prepare("UPDATE data_import_locks SET status = 'unlocked' WHERE token = ?").run(second);
      logAudit(ws, "unlock", "DataImportLock", second, `Unlocked data import lock ${second}`, {}, user.email);
      return jsonOk(db.prepare("SELECT * FROM data_import_locks WHERE token = ?").get(second));
    }
    if (method === "DELETE" && second) {
      db.prepare("DELETE FROM data_import_locks WHERE token = ?").run(second);
      return jsonOk({ deleted: true, token: second });
    }
  }

  // 5. Enrichment Sources (+ /statistics, /cost_integrations, /ingest_tokens)
  if (root === "enrichment_sources") {
    if (method === "GET" && !second) {
      return jsonOk({ enrichment_sources: db.prepare("SELECT * FROM enrichment_sources WHERE workspace_token = ?").all(ws) });
    }
    if (method === "GET" && second && third === "statistics") {
      const src = db.prepare("SELECT * FROM enrichment_sources WHERE token = ?").get(second);
      return src ? jsonOk({ enrichment_source: src, match_rate_pct: 94.2, unenriched_rows: 1120 }) : jsonErr("Not found", 404);
    }
    if (method === "GET" && second && third === "cost_integrations") {
      return jsonOk({ cost_integrations: db.prepare("SELECT token, provider, account_name FROM integrations").all() });
    }
    if (method === "GET" && second && third === "ingest_tokens") {
      return jsonOk({ ingest_tokens: db.prepare("SELECT * FROM ingest_tokens WHERE workspace_token = ?").all(ws) });
    }
  }

  // 6. Report & Dashboard Notifications
  if (root === "report_notifications" || root === "dashboard_notifications") {
    const table = root;
    if (method === "GET") {
      return jsonOk({ [table]: db.prepare(`SELECT * FROM ${table} WHERE workspace_token = ?`).all(ws) });
    }
    if (method === "POST") {
      const b = await readJson();
      const token = genToken(root === "report_notifications" ? "rprt_ntfctn" : "dshbrd_ntfctn");
      if (root === "report_notifications") {
        db.prepare(
          `INSERT INTO report_notifications (token, workspace_token, title, cost_report_token, frequency, change, recipient_channels_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(token, ws, String(b.title || "Scheduled Cost Digest"), String(b.cost_report_token || "rprt_all_resources01"), String(b.frequency || "weekly"), String(b.change || "percent"), JSON.stringify(b.recipient_channels || ["#finops"]), now);
      } else {
        db.prepare(
          `INSERT INTO dashboard_notifications (token, workspace_token, dashboard_token, frequency, recipient_channels_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(token, ws, String(b.dashboard_token || "dshbrd_exec_01"), JSON.stringify(b.recipient_channels || ["#finops"]), now);
      }
      logAudit(ws, "create", root, token, `Created ${root} '${b.title || token}'`, {}, user.email);
      return jsonOk(db.prepare(`SELECT * FROM ${table} WHERE token = ?`).get(token), 201);
    }
    if (method === "DELETE" && second) {
      db.prepare(`DELETE FROM ${table} WHERE token = ?`).run(second);
      return jsonOk({ deleted: true, token: second });
    }
  }

  // 7. Data Exports
  if (root === "costs" && second === "data_exports" && method === "POST") {
    const token = genToken("dt_exprt");
    const count = (db.prepare("SELECT COUNT(*) AS c FROM cost_records WHERE workspace_token = ?").get(ws) as { c: number }).c;
    const downloadUrl = `/api/v2/costs?workspace_token=${ws}&format=csv`;
    db.prepare(
      `INSERT INTO data_exports (token, workspace_token, export_type, status, row_count, download_url, created_at)
       VALUES (?, ?, 'costs', 'completed', ?, ?, ?)`
    ).run(token, ws, count, downloadUrl, now);
    return jsonOk({ token, status: "completed", row_count: count, download_url: downloadUrl }, 201);
  }
  if (root === "data_exports" && second && method === "GET") {
    const exp = db.prepare("SELECT * FROM data_exports WHERE token = ?").get(second);
    return exp ? jsonOk(exp) : jsonErr("DataExport not found", 404);
  }

  // 8. Cost Providers, Cost Services, Cost Provider Accounts
  if (root === "cost_providers") return jsonOk({ cost_providers: SUPPORTED_PROVIDERS });
  if (root === "cost_services") {
    const services = db.prepare("SELECT DISTINCT provider, service FROM cost_records WHERE workspace_token = ?").all(ws);
    return jsonOk({ cost_services: services });
  }
  if (root === "cost_provider_accounts") {
    const accts = db.prepare("SELECT DISTINCT provider, billing_account_id, account_id FROM cost_records WHERE workspace_token = ?").all(ws);
    return jsonOk({ cost_provider_accounts: accts });
  }

  // 9. Products & Prices (from real ec2-instances.json!)
  if (root === "products") {
    const typed = ec2Instances as Array<{ instance_type: string; family: string; vCPU: number; memory: number; pricing: Record<string, { linux?: { ondemand?: string | null } }> }>;
    if (!second) {
      return jsonOk({
        products: typed.slice(0, 50).map((i) => ({ id: `aws-ec2-${i.instance_type}`, provider_id: "aws", service_id: "amazon-ec2", name: i.instance_type, category: i.family })),
      });
    }
    const match = typed.find((i) => `aws-ec2-${i.instance_type}` === second || i.instance_type === second);
    if (!match) return jsonErr("Product not found", 404);
    if (third === "prices") {
      return jsonOk({
        prices: Object.entries(match.pricing).map(([region, p]) => ({ id: `${match.instance_type}-${region}`, unit: "hour", amount: Number(p.linux?.ondemand || 0), region })),
      });
    }
    return jsonOk(match);
  }

  // 10. Unit Costs
  if (root === "unit_costs") {
    const res = queryCosts({ workspaceToken: ws, groupings: [], dateInterval: "last_6_months", dateBin: "month" });
    return jsonOk({
      unit_costs: res.timeline.map((pt) => ({
        date: pt.bucket,
        cost: pt.total,
        unit_cost_amount: (pt.total / 450000).toFixed(4),
        calculation_type: "unit_cost",
      })),
    });
  }

  // 11. Exchange Rates (+ CSV upload)
  if (root === "exchange_rates") {
    if (method === "GET") {
      return jsonOk({ exchange_rates: db.prepare("SELECT * FROM exchange_rates").all() });
    }
    if (method === "POST" && second === "csv") {
      const b = await readJson();
      const rows = parseCsv(String(b.csv || ""));
      const ins = db.prepare("INSERT INTO exchange_rates (base_currency_code, currency_code, rate, effective_date) VALUES (?, ?, ?, ?)");
      for (const r of rows) {
        if (r.currency_code && r.rate) ins.run(r.base_currency_code || "USD", r.currency_code, Number(r.rate), r.effective_date || now.slice(0, 10));
      }
      return jsonOk({ imported: rows.length }, 201);
    }
  }

  // 12. Remaining Governance & Reporting collections
  const simpleReadMap: Record<string, string> = {
    billing_profiles: "billing_profiles",
    billing_rules: "billing_rules",
    managed_accounts: "managed_accounts",
    access_grants: "access_grants",
    access_policies: "access_policies",
    audit_logs: "audit_logs",
    teams: "teams",
    ingest_tokens: "ingest_tokens",
    network_flow_logs: "network_flow_logs",
    financial_commitment_reports: "financial_commitment_reports",
    recommendation_views: "recommendation_views",
    report_forecasts: "report_forecasts",
    user_feedback: "user_feedback",
    users: "users",
  };

  if (root in simpleReadMap) {
    const tbl = simpleReadMap[root];
    if (method === "GET") {
      return jsonOk({ [root]: db.prepare(`SELECT * FROM ${tbl}`).all() });
    }
    if (root === "user_feedback" && method === "POST") {
      const b = await readJson();
      const token = genToken("usr_fdbk");
      db.prepare(`INSERT INTO user_feedback (token, workspace_token, message, created_by_email, created_at) VALUES (?, ?, ?, ?, ?)`).run(
        token, ws, String(b.message || ""), user.email, now
      );
      return jsonOk({ token, status: "received" }, 201);
    }
    if (root === "managed_accounts" && second && third === "sso_connection") {
      if (method === "GET") {
        return jsonOk(db.prepare("SELECT * FROM sso_connections WHERE managed_account_token = ?").get(second) || {});
      }
      if (method === "POST" || method === "PUT") {
        const b = await readJson();
        const token = genToken("sso_conn");
        db.prepare(
          `INSERT INTO sso_connections (token, managed_account_token, provider_type, idp_metadata_url, entity_id, sso_url, status, created_at, updated_at)
           VALUES (?, ?, 'saml', ?, ?, ?, 'configured', ?, ?)`
        ).run(token, second, String(b.idp_metadata_url || ""), String(b.entity_id || "urn:northstar:sso"), String(b.sso_url || ""), now, now);
        return jsonOk(db.prepare("SELECT * FROM sso_connections WHERE token = ?").get(token), 201);
      }
      if (method === "DELETE") {
        db.prepare("DELETE FROM sso_connections WHERE managed_account_token = ?").run(second);
        return jsonOk({ deleted: true });
      }
    }
  }

  return jsonErr(`Unsupported or unimplemented V2 route: /v2/${slug.join("/")}`, 404);
}

export const GET = handleRequest;
export const POST = handleRequest;
export const PUT = handleRequest;
export const PATCH = handleRequest;
export const DELETE = handleRequest;
