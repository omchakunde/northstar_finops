import { NextRequest } from "next/server";
import { getRequestUser, hasRole } from "@/lib/auth";
import { genToken, getDb, logAudit } from "@/lib/db";
import { queryCosts } from "@/lib/cost-engine";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";
import { validateVql } from "@/lib/vql";

function hydrateReport(r: Record<string, unknown>) {
  return {
    token: r.token,
    workspace_token: r.workspace_token,
    folder_token: r.folder_token,
    title: r.title,
    filter: r.filter,
    groupings: r.groupings,
    settings: JSON.parse((r.settings_json as string) || "{}"),
    chart_type: r.chart_type,
    date_bin: r.date_bin,
    date_interval: r.date_interval,
    start_date: r.start_date,
    end_date: r.end_date,
    previous_period_start_date: r.previous_period_start_date,
    previous_period_end_date: r.previous_period_end_date,
    saved_filter_tokens: JSON.parse((r.saved_filter_tokens_json as string) || "[]"),
    business_metric_tokens_with_metadata: JSON.parse((r.business_metric_tokens_json as string) || "[]"),
    custom_calculation_tokens: JSON.parse((r.custom_calculation_tokens_json as string) || "[]"),
    chart_settings: JSON.parse((r.chart_settings_json as string) || "{}"),
    is_default: Boolean(r.is_default),
    created_at: r.created_at,
  };
}

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const url = new URL(req.url);
  const withSummary = url.searchParams.get("with_summary") === "1";
  const rows = getDb()
    .prepare("SELECT * FROM cost_reports WHERE workspace_token = ? ORDER BY is_default DESC, created_at ASC")
    .all(ws) as Array<Record<string, unknown>>;

  const cost_reports = rows.map((r) => {
    const base = hydrateReport(r);
    if (!withSummary) return base;
    const summary = queryCosts({
      workspaceToken: ws,
      filter: base.filter as string,
      savedFilterTokens: base.saved_filter_tokens as string[],
      groupings: String(base.groupings || "provider,service").split(",").map((s) => s.trim()),
      dateInterval: base.date_interval as string,
      startDate: base.start_date as string | null,
      endDate: base.end_date as string | null,
      dateBin: base.date_bin as string,
      settings: base.settings as Record<string, boolean>,
      limit: 10,
    });
    return {
      ...base,
      summary: {
        totalCost: summary.totalCost,
        previousTotalCost: summary.previousTotalCost,
        changePct: summary.changePct,
        timeline: summary.timeline,
        seriesNames: summary.seriesNames,
        window: summary.window,
      },
    };
  });

  return jsonOk({ cost_reports });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const user = getRequestUser(req);
  if (!hasRole(user, "Editor")) return jsonErr(`Forbidden for role '${user.role}'`, 403);
  const body = (await req.json()) as {
    title?: string;
    workspace_token?: string;
    folder_token?: string | null;
    filter?: string;
    groupings?: string;
    chart_type?: string;
    date_bin?: string;
    date_interval?: string;
    start_date?: string | null;
    end_date?: string | null;
    saved_filter_tokens?: string[];
    settings?: Record<string, boolean>;
  };

  if (!body.title?.trim()) return jsonErr("Title is required");
  const vqlCheck = validateVql(body.filter);
  if (!vqlCheck.valid) return jsonErr(`Invalid VQL filter: ${vqlCheck.error}`);

  const targetWs = body.workspace_token || ws;
  const token = genToken("rprt");
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO cost_reports (
        token, workspace_token, folder_token, title, filter, groupings,
        settings_json, chart_type, date_bin, date_interval, start_date, end_date,
        saved_filter_tokens_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      token,
      targetWs,
      body.folder_token ?? null,
      body.title.trim(),
      body.filter ?? "",
      body.groupings ?? "provider,service",
      JSON.stringify(
        body.settings ?? {
          include_credits: true,
          include_refunds: true,
          include_discounts: true,
          include_tax: true,
          amortize: true,
          unallocated: false,
        }
      ),
      body.chart_type ?? "bar",
      body.date_bin ?? "month",
      body.date_interval ?? "last_3_months",
      body.start_date ?? null,
      body.end_date ?? null,
      JSON.stringify(body.saved_filter_tokens ?? []),
      now
    );

  logAudit(targetWs, "create", "CostReport", token, `Created Cost Report '${body.title.trim()}'`);
  const created = getDb().prepare("SELECT * FROM cost_reports WHERE token = ?").get(token) as Record<string, unknown>;
  return jsonOk(hydrateReport(created), 201);
}
