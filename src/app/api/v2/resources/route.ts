import { NextRequest } from "next/server";
import { genToken, getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").toLowerCase();
  const provider = url.searchParams.get("provider");
  const db = getDb();

  const rows = db
    .prepare("SELECT * FROM resources WHERE workspace_token = ? ORDER BY created_at DESC")
    .all(ws) as Array<Record<string, unknown>>;

  const resources = rows
    .map((r) => {
      const metadata = JSON.parse((r.metadata_json as string) || "{}");
      const tags = JSON.parse((r.tags_json as string) || "{}");
      return {
        token: String(r.token),
        uuid: String(r.uuid),
        type: String(r.type),
        label: String(r.label),
        provider: String(r.provider),
        account_id: String(r.account_id),
        billing_account_id: String(r.billing_account_id),
        region: String(r.region),
        metadata,
        tags,
        created_at: String(r.created_at),
      };
    })
    .filter((r) => {
      if (provider && provider !== "all" && r.provider !== provider) return false;
      if (
        q &&
        !r.label.toLowerCase().includes(q) &&
        !r.uuid.toLowerCase().includes(q) &&
        !r.type.toLowerCase().includes(q) &&
        !r.provider.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

  const resource_reports = db
    .prepare("SELECT * FROM resource_reports WHERE workspace_token = ?")
    .all(ws) as Array<Record<string, unknown>>;

  return jsonOk({
    resources,
    resource_reports: resource_reports.map((rr) => ({
      ...rr,
      columns: JSON.parse((rr.columns_json as string) || "[]"),
    })),
  });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as { title?: string; filter?: string; columns?: string[] };
  if (!body.title?.trim()) return jsonErr("Title is required");
  const token = genToken("rsrc_rprt");
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO resource_reports (token, workspace_token, title, filter, columns_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      token,
      ws,
      body.title.trim(),
      body.filter || "",
      JSON.stringify(body.columns ?? ["label", "provider", "type", "account_id", "region", "six_month_cost"]),
      now
    );
  logAudit(ws, "create", "ResourceReport", token, `Created Resource Report '${body.title.trim()}'`);
  return jsonOk(getDb().prepare("SELECT * FROM resource_reports WHERE token = ?").get(token), 201);
}
