import { NextRequest } from "next/server";
import { genToken, getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const db = getDb();
  const billing_rules = db.prepare("SELECT * FROM billing_rules ORDER BY created_at DESC").all();
  const billing_profiles = db.prepare("SELECT * FROM billing_profiles").all();
  const managed_accounts = db.prepare("SELECT * FROM managed_accounts ORDER BY created_at DESC").all();
  const invoices = db.prepare("SELECT * FROM invoices ORDER BY created_at DESC").all();
  const exchange_rates = db.prepare("SELECT * FROM exchange_rates").all();
  const teams = db.prepare("SELECT * FROM teams").all();
  const access_policies = db.prepare("SELECT * FROM access_policies WHERE workspace_token = ?").all(ws);
  const audit_logs = db
    .prepare("SELECT * FROM audit_logs WHERE workspace_token = ? ORDER BY created_at DESC LIMIT 100")
    .all(ws);
  const ingest_tokens = db
    .prepare("SELECT * FROM ingest_tokens WHERE workspace_token = ? ORDER BY created_at DESC")
    .all(ws);

  return jsonOk({
    billing_rules,
    billing_profiles,
    managed_accounts,
    invoices,
    exchange_rates,
    teams,
    access_policies,
    audit_logs,
    ingest_tokens,
  });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as {
    kind: "billing_rule" | "managed_account" | "invoice" | "approve_invoice" | "team" | "access_policy" | "ingest_token";
    payload?: Record<string, unknown>;
  };
  const db = getDb();
  const now = new Date().toISOString();
  const p = body.payload ?? {};

  switch (body.kind) {
    case "billing_rule": {
      const token = genToken("bllng_rl");
      db.prepare(
        `INSERT INTO billing_rules (token, title, type, provider, service, percentage, start_date, apply_to_all, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        token,
        String(p.title || "Custom Markup Rule"),
        String(p.type || "Adjustment"),
        String(p.provider || "aws"),
        String(p.service || ""),
        String(p.percentage || "5.0"),
        now.slice(0, 10),
        p.apply_to_all ? 1 : 0,
        now
      );
      logAudit(ws, "create", "BillingRule", token, `Created Billing Rule '${p.title}'`);
      return jsonOk(db.prepare("SELECT * FROM billing_rules WHERE token = ?").get(token), 201);
    }
    case "managed_account": {
      const token = genToken("mngd_accnt");
      db.prepare(
        `INSERT INTO managed_accounts (token, name, contact_email, email_domain, payment_terms_days, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        token,
        String(p.name || "New Managed Account"),
        String(p.contact_email || "billing@customer.example"),
        String(p.email_domain || "customer.example"),
        Number(p.payment_terms_days || 30),
        now
      );
      logAudit(ws, "create", "ManagedAccount", token, `Created Managed Account '${p.name}'`);
      return jsonOk(db.prepare("SELECT * FROM managed_accounts WHERE token = ?").get(token), 201);
    }
    case "invoice": {
      const token = genToken("inv");
      const acctToken = String(p.account_token || "mngd_accnt_01");
      const acct = db.prepare("SELECT name FROM managed_accounts WHERE token = ?").get(acctToken) as
        | { name: string }
        | undefined;
      const num = `INV-2026-${String(Math.floor(100 + Math.random() * 900))}`;
      const total = Number(p.total || 42500);
      db.prepare(
        `INSERT INTO invoices (token, invoice_number, account_token, account_name, billing_period_start, billing_period_end, total, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)`
      ).run(
        token,
        num,
        acctToken,
        acct?.name || "Managed Account",
        String(p.billing_period_start || "2026-12-01"),
        String(p.billing_period_end || "2026-12-31"),
        total,
        now,
        now
      );
      logAudit(ws, "create", "Invoice", token, `Generated Invoice ${num} ($${total})`);
      return jsonOk(db.prepare("SELECT * FROM invoices WHERE token = ?").get(token), 201);
    }
    case "approve_invoice": {
      const token = String(p.token || "");
      db.prepare("UPDATE invoices SET status = 'approved', updated_at = ? WHERE token = ?").run(now, token);
      logAudit(ws, "approve", "Invoice", token, `Approved Invoice ${token}`);
      return jsonOk(db.prepare("SELECT * FROM invoices WHERE token = ?").get(token));
    }
    case "team": {
      const token = genToken("team");
      db.prepare(
        `INSERT INTO teams (token, name, description, workspace_tokens_json, user_tokens_json, created_at)
         VALUES (?, ?, ?, ?, '[]', ?)`
      ).run(token, String(p.name || "New Team"), String(p.description || ""), JSON.stringify([ws]), now);
      logAudit(ws, "create", "Team", token, `Created Team '${p.name}'`);
      return jsonOk(db.prepare("SELECT * FROM teams WHERE token = ?").get(token), 201);
    }
    case "access_policy": {
      const token = genToken("acs_plcy");
      db.prepare(
        `INSERT INTO access_policies (token, workspace_token, title, document_json, created_at) VALUES (?, ?, ?, ?, ?)`
      ).run(
        token,
        ws,
        String(p.title || "Custom Access Policy"),
        JSON.stringify(p.document || { version: "2026-01", statements: [{ effect: "Allow", actions: ["cost_reports:read"], resources: ["*"] }] }),
        now
      );
      logAudit(ws, "create", "AccessPolicy", token, `Created Access Policy '${p.title}'`);
      return jsonOk(db.prepare("SELECT * FROM access_policies WHERE token = ?").get(token), 201);
    }
    case "ingest_token": {
      const token = genToken("ing_tok");
      const preview = `vntg_ing_••••••••${token.slice(-4)}`;
      db.prepare(
        `INSERT INTO ingest_tokens (token_id, workspace_token, description, token_preview, created_at) VALUES (?, ?, ?, ?, ?)`
      ).run(token, ws, String(p.description || "Custom Ingest Token"), preview, now);
      logAudit(ws, "create", "IngestToken", token, `Created Ingest Token '${p.description}'`);
      return jsonOk(db.prepare("SELECT * FROM ingest_tokens WHERE token_id = ?").get(token), 201);
    }
    default:
      return jsonErr("Unknown governance kind");
  }
}
