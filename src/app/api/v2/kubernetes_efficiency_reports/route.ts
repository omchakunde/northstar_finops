import { NextRequest } from "next/server";
import { genToken, getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const url = new URL(req.url);
  const groupBy = url.searchParams.get("group_by") || "namespace";
  const cluster = url.searchParams.get("cluster");
  const db = getDb();

  const reports = db
    .prepare("SELECT * FROM kubernetes_efficiency_reports WHERE workspace_token = ?")
    .all(ws);

  const allowedCol = ["cluster_id", "namespace", "controller", "category", "pod"].includes(groupBy)
    ? groupBy
    : "namespace";

  const where = cluster ? "WHERE workspace_token = ? AND cluster_id = ?" : "WHERE workspace_token = ?";
  const params = cluster ? [ws, cluster] : [ws];

  const breakdown = db
    .prepare(
      `SELECT ${allowedCol} AS dimension,
              COUNT(DISTINCT pod) AS pod_count,
              ROUND(SUM(amount), 2) AS total_cost,
              ROUND(SUM(idle_cost), 2) AS idle_cost,
              ROUND(SUM(amount) - SUM(idle_cost), 2) AS used_cost,
              ROUND(AVG(cpu_efficiency), 1) AS cpu_efficiency,
              ROUND(AVG(memory_efficiency), 1) AS memory_efficiency
       FROM kubernetes_metrics
       ${where}
       GROUP BY ${allowedCol}
       ORDER BY total_cost DESC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  const daily = db
    .prepare(
      `SELECT accrued_at AS date,
              ROUND(SUM(amount), 2) AS total_cost,
              ROUND(SUM(idle_cost), 2) AS idle_cost,
              ROUND(SUM(amount) - SUM(idle_cost), 2) AS used_cost
       FROM kubernetes_metrics
       ${where}
       GROUP BY accrued_at
       ORDER BY accrued_at ASC`
    )
    .all(...params);

  const clusters = db
    .prepare("SELECT DISTINCT cluster_id FROM kubernetes_metrics WHERE workspace_token = ?")
    .all(ws) as Array<{ cluster_id: string }>;

  return jsonOk({
    kubernetes_efficiency_reports: reports,
    group_by: allowedCol,
    clusters: clusters.map((c) => c.cluster_id),
    breakdown,
    daily,
  });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as { title?: string; groupings?: string; aggregated_by?: string };
  if (!body.title?.trim()) return jsonErr("Title is required");
  const token = genToken("k8s_eff");
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO kubernetes_efficiency_reports (token, workspace_token, title, groupings, aggregated_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(token, ws, body.title.trim(), body.groupings || "namespace", body.aggregated_by || "amount", now);
  logAudit(ws, "create", "KubernetesEfficiencyReport", token, `Created K8s report '${body.title.trim()}'`);
  return jsonOk(getDb().prepare("SELECT * FROM kubernetes_efficiency_reports WHERE token = ?").get(token), 201);
}
