import { NextRequest } from "next/server";
import { genToken, getDb, logAudit } from "@/lib/db";
import { queryCosts } from "@/lib/cost-engine";
import { jsonErr, jsonOk, parseCsv, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM business_metrics WHERE workspace_token = ? ORDER BY created_at DESC")
    .all(ws) as Array<Record<string, unknown>>;

  const business_metrics = rows.map((m) => {
    const values = JSON.parse((m.values_json as string) || "[]") as Array<{
      date: string;
      amount: number;
      label?: string;
    }>;
    const attached = JSON.parse((m.cost_report_tokens_json as string) || "[]") as Array<{
      cost_report_token: string;
      unit_scale?: string;
    }>;

    // Compute live unit cost per month for the first attached report
    let unit_costs: Array<{ date: string; cost: number; metric_amount: number; unit_cost: number }> = [];
    if (attached.length > 0) {
      const rpt = db
        .prepare("SELECT * FROM cost_reports WHERE token = ?")
        .get(attached[0].cost_report_token) as Record<string, unknown> | undefined;
      if (rpt) {
        const res = queryCosts({
          workspaceToken: ws,
          filter: rpt.filter as string,
          groupings: [],
          dateInterval: "last_6_months",
          dateBin: "month",
        });
        const scale = attached[0].unit_scale === "per_thousand" ? 1000 : 1;
        unit_costs = res.timeline.map((pt) => {
          const monthPrefix = pt.bucket.slice(0, 7);
          const metricSum = values
            .filter((v) => v.date.slice(0, 7) === monthPrefix)
            .reduce((acc, v) => acc + Number(v.amount || 0), 0);
          return {
            date: monthPrefix,
            cost: pt.total,
            metric_amount: metricSum,
            unit_cost: metricSum > 0 ? Number(((pt.total / metricSum) * scale).toFixed(4)) : 0,
          };
        });
      }
    }

    return {
      token: m.token,
      workspace_token: m.workspace_token,
      title: m.title,
      import_type: m.import_type,
      integration_token: m.integration_token,
      cost_report_tokens_with_metadata: attached,
      values,
      unit_costs,
      created_at: m.created_at,
    };
  });

  return jsonOk({ business_metrics });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as {
    title?: string;
    import_type?: string;
    cost_report_token?: string;
    unit_scale?: string;
    csv?: string;
    values?: Array<{ date: string; amount: number; label?: string }>;
  };
  if (!body.title?.trim()) return jsonErr("Title is required");
  let values = body.values ?? [];
  if (body.csv) {
    const parsed = parseCsv(body.csv);
    values = parsed
      .map((r) => ({
        date: r.date || r.timestamp || "2026-12-01",
        amount: Number(r.amount || r.value || 0),
        label: r.label || "default",
      }))
      .filter((v) => Number.isFinite(v.amount));
  }

  const token = genToken("bsns_mtrc");
  const now = new Date().toISOString();
  const attached = body.cost_report_token
    ? [{ cost_report_token: body.cost_report_token, unit_scale: body.unit_scale || "per_unit" }]
    : [];

  getDb()
    .prepare(
      `INSERT INTO business_metrics (token, workspace_token, title, import_type, cost_report_tokens_json, values_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(token, ws, body.title.trim(), body.import_type || "csv", JSON.stringify(attached), JSON.stringify(values), now);

  logAudit(ws, "create", "BusinessMetric", token, `Created Business Metric '${body.title.trim()}' (${values.length} datapoints)`);
  return jsonOk({ token, title: body.title.trim(), values_count: values.length }, 201);
}
