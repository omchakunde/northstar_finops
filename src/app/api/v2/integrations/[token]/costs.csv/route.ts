import { NextRequest } from "next/server";
import { genToken, getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk, parseCsv, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const ws = resolveWorkspaceToken(req.url);
  const { token } = await context.params;
  const db = getDb();
  const integration = db
    .prepare("SELECT * FROM integrations WHERE token = ?")
    .get(token) as Record<string, unknown> | undefined;
  if (!integration) return jsonErr("Integration not found", 404);

  const body = (await req.json()) as { filename?: string; csv?: string };
  if (!body.csv?.trim()) return jsonErr("CSV payload is required");

  const parsed = parseCsv(body.csv);
  if (parsed.length === 0) {
    return jsonErr("No data rows found in CSV (need header + at least 1 row)");
  }

  const uploadToken = genToken("upld");
  const now = new Date().toISOString();
  const insertCost = db.prepare(
    `INSERT INTO cost_records (
      workspace_token, integration_token, upload_token, accrued_at, amount, currency,
      usage_amount, usage_unit, provider, billing_account_id, account_id, service,
      region, resource_id, resource_name, cost_category, cost_subcategory, charge_type, tags_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  let totalAmount = 0;
  let inserted = 0;
  db.exec("BEGIN");
  try {
    for (const row of parsed) {
      // Support both Northstar Custom Provider CSV & FinOps FOCUS columns!
      const accruedAt =
        (row.accrued_at || row.chargeperiodstart || row.date || "2026-12-20").slice(0, 10);
      const amount = Number(row.amount || row.billedcost || row.effectivecost || row.cost || 0);
      if (!Number.isFinite(amount)) continue;
      const service = row.service || row.servicename || "Custom Service";
      const provider = row.provider || (integration.provider as string) || "custom_provider";
      const region = row.region || row.regionid || "global";
      const accountId = row.account_id || row.subaccountid || (integration.account_identifier as string);
      const resourceId = row.resource_id || row.resourceid || `${provider}:${service}:${inserted + 1}`;
      const resourceName = row.resource_name || row.resourcename || resourceId;
      const category = row.cost_category || row.servicecategory || "Custom";
      const subcategory = row.cost_subcategory || service;
      const chargeType = row.charge_type || row.chargecategory || "Usage";
      const usageAmount = Number(row.usage_amount || row.consumedquantity || 1);
      const usageUnit = row.usage_unit || row.consumedunit || "Units";

      const tags: Record<string, string> = {};
      if (row.tags) {
        try {
          Object.assign(tags, JSON.parse(row.tags));
        } catch {
          for (const pair of row.tags.split(";")) {
            const [k, v] = pair.split(":");
            if (k && v) tags[k.trim()] = v.trim();
          }
        }
      }
      if (row.team) tags.team = row.team;
      if (row.environment) tags.environment = row.environment;

      insertCost.run(
        ws,
        token,
        uploadToken,
        accruedAt,
        amount,
        row.currency || "USD",
        Number.isFinite(usageAmount) ? usageAmount : 1,
        usageUnit,
        provider,
        integration.account_identifier as string,
        accountId,
        service,
        region,
        resourceId,
        resourceName,
        category,
        subcategory,
        chargeType,
        JSON.stringify(tags)
      );
      totalAmount += amount;
      inserted++;
    }

    db.prepare(
      `INSERT INTO user_costs_uploads (token, integration_token, filename, row_count, total_amount, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(uploadToken, token, body.filename || "upload.csv", inserted, Number(totalAmount.toFixed(2)), now);

    db.prepare("UPDATE integrations SET last_updated = ?, status = 'imported' WHERE token = ?").run(now, token);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    return jsonErr(err instanceof Error ? err.message : String(err), 500);
  }

  logAudit(ws, "import", "UserCostsUpload", uploadToken, `Imported ${inserted} cost rows ($${totalAmount.toFixed(2)}) into ${integration.account_name}`);
  return jsonOk({
    upload_token: uploadToken,
    integration_token: token,
    rows_imported: inserted,
    total_amount: Number(totalAmount.toFixed(2)),
  }, 201);
}
