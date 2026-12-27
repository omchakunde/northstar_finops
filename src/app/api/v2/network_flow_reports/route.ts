import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const db = getDb();
  const network_flow_reports = db
    .prepare("SELECT * FROM network_flow_reports WHERE workspace_token = ?")
    .all(ws);

  const byCategory = db
    .prepare(
      `SELECT traffic_category, region, peer_region, source_resource, destination_resource,
              ROUND(SUM(bytes_transferred) / 1000000000.0, 2) AS gb_transferred,
              ROUND(SUM(cost_amount), 2) AS cost_amount
       FROM network_flow_logs
       WHERE workspace_token = ?
       GROUP BY traffic_category, region, peer_region, source_resource, destination_resource
       ORDER BY cost_amount DESC`
    )
    .all(ws);

  const daily = db
    .prepare(
      `SELECT accrued_at AS date,
              ROUND(SUM(bytes_transferred) / 1000000000.0, 2) AS gb_transferred,
              ROUND(SUM(cost_amount), 2) AS cost_amount
       FROM network_flow_logs
       WHERE workspace_token = ?
       GROUP BY accrued_at
       ORDER BY accrued_at ASC`
    )
    .all(ws);

  return jsonOk({ network_flow_reports, breakdown: byCategory, daily });
}
