import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { queryCosts } from "@/lib/cost-engine";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";
import { validateVql } from "@/lib/vql";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const url = new URL(req.url);
  const costReportToken = url.searchParams.get("cost_report_token");
  let filter = url.searchParams.get("filter") || "";
  let groupings = (url.searchParams.get("groupings") || "provider,service")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  let dateInterval = url.searchParams.get("date_interval") || "last_30_days";
  let dateBin = url.searchParams.get("date_bin") || "day";
  let startDate = url.searchParams.get("start_date");
  let endDate = url.searchParams.get("end_date");
  let workspaceToken = ws;

  if (costReportToken) {
    const rpt = getDb()
      .prepare("SELECT * FROM cost_reports WHERE token = ?")
      .get(costReportToken) as Record<string, unknown> | undefined;
    if (!rpt) return jsonErr("CostReport not found", 404);
    workspaceToken = rpt.workspace_token as string;
    if (!url.searchParams.has("filter")) filter = rpt.filter as string;
    if (!url.searchParams.has("groupings"))
      groupings = String(rpt.groupings || "provider,service").split(",").map((s) => s.trim());
    if (!url.searchParams.has("date_interval")) dateInterval = rpt.date_interval as string;
    if (!url.searchParams.has("date_bin")) dateBin = rpt.date_bin as string;
    if (!startDate) startDate = rpt.start_date as string | null;
    if (!endDate) endDate = rpt.end_date as string | null;
  }

  const check = validateVql(filter);
  if (!check.valid) return jsonErr(`Invalid VQL: ${check.error}`);

  const result = queryCosts({
    workspaceToken,
    filter,
    groupings,
    dateInterval,
    startDate,
    endDate,
    dateBin,
    limit: Number(url.searchParams.get("limit") || 250),
  });

  if (url.searchParams.get("format") === "csv") {
    const header = "accrued_at,provider,account_id,service,region,resource_id,charge_type,amount,currency,tags";
    const lines = result.rawCosts.map((c) =>
      [
        c.accrued_at,
        c.provider,
        c.account_id,
        `"${c.service.replace(/"/g, '""')}"`,
        c.region,
        `"${c.resource_id}"`,
        c.charge_type,
        c.amount,
        c.currency,
        `"${c.tags.join("; ")}"`,
      ].join(",")
    );
    return new NextResponse([header, ...lines].join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="northstar-costs-${result.window.startDate}.csv"`,
      },
    });
  }

  return jsonOk({
    total_cost: result.totalCost,
    previous_total_cost: result.previousTotalCost,
    change_pct: result.changePct,
    window: result.window,
    costs: result.rawCosts,
    breakdown: result.breakdown,
    timeline: result.timeline,
  });
}
