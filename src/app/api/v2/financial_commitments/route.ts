import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { queryCosts } from "@/lib/cost-engine";
import { jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const db = getDb();
  const financial_commitments = db
    .prepare("SELECT * FROM financial_commitments WHERE workspace_token = ?")
    .all(ws) as Array<Record<string, unknown>>;
  const financial_commitment_reports = db
    .prepare("SELECT * FROM financial_commitment_reports WHERE workspace_token = ?")
    .all(ws);

  // Compute Savings Plans / Covered vs On-Demand monthly timeline for the Overview widget!
  const awsCompute = queryCosts({
    workspaceToken: ws,
    filter: "costs.provider = 'aws'",
    groupings: ["category"],
    dateInterval: "last_6_months",
    dateBin: "month",
  });

  const avgCoverage =
    financial_commitments.length > 0
      ? financial_commitments.reduce((acc, c) => acc + Number(c.coverage_pct), 0) /
        financial_commitments.length
      : 74;

  const coverageTimeline = awsCompute.timeline.map((pt) => {
    const committed = Number((pt.total * (avgCoverage / 100)).toFixed(2));
    const onDemand = Number(Math.max(0, pt.total - committed).toFixed(2));
    return {
      bucket: pt.bucket,
      committed,
      on_demand: onDemand,
      total: pt.total,
      coverage_pct: Number(avgCoverage.toFixed(1)),
    };
  });

  return jsonOk({
    financial_commitments,
    financial_commitment_reports,
    coverage_timeline: coverageTimeline,
  });
}
