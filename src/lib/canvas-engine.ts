import { genToken, getDb, logAudit } from "./db";
import { queryCosts } from "./cost-engine";
import { ensureSeeded } from "./seed";
import ec2Instances from "@/data/ec2-instances.json";

export interface CanvasColumn {
  key: string;
  title: string;
  type: "string" | "currency" | "number" | "percent" | "date";
}

export interface CanvasData {
  columns: CanvasColumn[];
  rows: Array<Record<string, string | number | null>>;
  totals?: Record<string, string | number | null>;
  summary?: string;
}

export function generateCanvasFromPrompt(
  workspaceToken: string,
  prompt: string
): CanvasData {
  const lower = prompt.toLowerCase();

  // Detect date interval
  let dateInterval = "last_3_months";
  if (lower.includes("6 month")) dateInterval = "last_6_months";
  else if (lower.includes("12 month") || lower.includes("year"))
    dateInterval = "last_12_months";
  else if (lower.includes("30 day")) dateInterval = "last_30_days";
  else if (lower.includes("7 day") || lower.includes("week"))
    dateInterval = "last_7_days";
  else if (lower.includes("this month")) dateInterval = "this_month";
  else if (lower.includes("last month")) dateInterval = "last_month";

  // Detect provider filter
  const filters: string[] = [];
  if (/\baws\b/.test(lower)) filters.push("costs.provider = 'aws'");
  else if (/\bgcp\b|google cloud/.test(lower))
    filters.push("costs.provider = 'gcp'");
  else if (/\bazure\b/.test(lower)) filters.push("costs.provider = 'azure'");
  else if (/openai|anthropic|llm|\bai\b/.test(lower))
    filters.push(
      "(costs.provider IN ('open_ai', 'anthropic') OR costs.service LIKE '%Bedrock%')"
    );
  else if (/snowflake/.test(lower))
    filters.push("costs.provider = 'snowflake'");

  // Kubernetes Canvas mode
  if (lower.includes("kubernetes") || lower.includes("k8s") || lower.includes("namespace")) {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT namespace, cluster_id,
                ROUND(SUM(amount), 2) AS total_cost,
                ROUND(SUM(idle_cost), 2) AS idle_cost,
                ROUND(AVG(cpu_efficiency), 1) AS cpu_eff,
                ROUND(AVG(memory_efficiency), 1) AS mem_eff
         FROM kubernetes_metrics
         WHERE workspace_token = ?
         GROUP BY cluster_id, namespace
         ORDER BY total_cost DESC`
      )
      .all(workspaceToken) as Array<{
      namespace: string;
      cluster_id: string;
      total_cost: number;
      idle_cost: number;
      cpu_eff: number;
      mem_eff: number;
    }>;
    const sumCost = rows.reduce((a, r) => a + r.total_cost, 0);
    const sumIdle = rows.reduce((a, r) => a + r.idle_cost, 0);
    return {
      columns: [
        { key: "cluster_id", title: "Cluster", type: "string" },
        { key: "namespace", title: "Namespace", type: "string" },
        { key: "total_cost", title: "Total Cost", type: "currency" },
        { key: "idle_cost", title: "Idle Cost", type: "currency" },
        { key: "cpu_eff", title: "CPU Efficiency", type: "percent" },
        { key: "mem_eff", title: "Memory Efficiency", type: "percent" },
      ],
      rows,
      totals: {
        cluster_id: "Total",
        namespace: `${rows.length} namespaces`,
        total_cost: Number(sumCost.toFixed(2)),
        idle_cost: Number(sumIdle.toFixed(2)),
        cpu_eff: rows.length
          ? Number(
              (rows.reduce((a, r) => a + r.cpu_eff, 0) / rows.length).toFixed(1)
            )
          : 0,
        mem_eff: rows.length
          ? Number(
              (rows.reduce((a, r) => a + r.mem_eff, 0) / rows.length).toFixed(1)
            )
          : 0,
      },
      summary: `Kubernetes efficiency across ${rows.length} namespaces ($${sumIdle.toFixed(2)} idle spend).`,
    };
  }

  // Detect groupings
  const groupings: string[] = [];
  if (lower.includes("business_unit") || lower.includes("virtual tag"))
    groupings.push("tag:business_unit");
  else if (lower.includes("team")) groupings.push("tag:team");
  else if (lower.includes("environment") || lower.includes("env"))
    groupings.push("tag:environment");
  else {
    if (lower.includes("provider")) groupings.push("provider");
    if (lower.includes("service")) groupings.push("service");
    if (lower.includes("region")) groupings.push("region");
    if (lower.includes("account")) groupings.push("account_id");
    if (lower.includes("resource")) groupings.push("resource_id");
    if (lower.includes("category")) groupings.push("category");
  }
  if (groupings.length === 0) groupings.push("provider", "service");

  const res = queryCosts({
    workspaceToken,
    filter: filters.join(" AND "),
    groupings,
    dateInterval,
    dateBin: "month",
  });

  const limitMatch = lower.match(/top\s+(\d+)/);
  const limit = limitMatch ? Math.min(50, Number(limitMatch[1])) : 25;
  const sliced = res.breakdown.slice(0, limit);

  const columns: CanvasColumn[] = groupings.map((g) => ({
    key: g,
    title: g.startsWith("tag:")
      ? `Tag: ${g.slice(4)}`
      : g.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    type: "string",
  }));
  columns.push(
    { key: "accrued_cost", title: "Accrued Cost", type: "currency" },
    { key: "previous_cost", title: "Previous Period", type: "currency" },
    { key: "change_pct", title: "Change %", type: "percent" },
    { key: "share_pct", title: "Share of Total", type: "percent" }
  );

  const rows = sliced.map((r) => {
    const out: Record<string, string | number | null> = {};
    for (const g of groupings) out[g] = r.dimensions[g] ?? "";
    out.accrued_cost = r.accruedCost;
    out.previous_cost = r.previousCost;
    out.change_pct = r.changePct;
    out.share_pct = r.sharePct;
    return out;
  });

  const totals: Record<string, string | number | null> = {};
  for (const g of groupings) totals[g] = g === groupings[0] ? "Total" : "";
  totals.accrued_cost = res.totalCost;
  totals.previous_cost = res.previousTotalCost;
  totals.change_pct = res.changePct;
  totals.share_pct = 100;

  return {
    columns,
    rows,
    totals,
    summary: `Generated ${rows.length} rows (${res.window.startDate} to ${res.window.endDate}), total $${res.totalCost.toLocaleString("en-US", { minimumFractionDigits: 2 })}.`,
  };
}

export interface AgentActionResult {
  reply: string;
  createdResource?: { type: string; token: string; title: string; url: string };
  table?: CanvasData;
}

export function runFinOpsAgentTurn(
  workspaceToken: string,
  userMessage: string
): AgentActionResult {
  ensureSeeded();
  const db = getDb();
  const lower = userMessage.toLowerCase();

  // Action: Create Cost Report
  if (
    (lower.includes("create") || lower.includes("make")) &&
    lower.includes("cost report")
  ) {
    const token = genToken("rprt");
    const filter = lower.includes("aws")
      ? "costs.provider = 'aws'"
      : lower.includes("ai") || lower.includes("llm")
        ? "costs.provider IN ('open_ai', 'anthropic') OR costs.service LIKE '%Bedrock%'"
        : "";
    const titleMatch = userMessage.match(/["']([^"']+)["']/);
    const title = titleMatch
      ? titleMatch[1]
      : lower.includes("ai")
        ? "Agent: AI & LLM Spend"
        : "Agent: Custom Cost Report";
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO cost_reports (token, workspace_token, title, filter, groupings, chart_type, date_bin, date_interval, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(token, workspaceToken, title, filter, "provider,service", "bar", "month", "last_3_months", now);
    logAudit(workspaceToken, "create", "CostReport", token, `FinOps Agent created Cost Report '${title}'`);
    return {
      reply: `Created Cost Report **${title}** (\`${token}\`) with VQL filter \`${filter || "(All Providers)"}\`. You can open it directly under Reporting.`,
      createdResource: {
        type: "CostReport",
        token,
        title,
        url: `/reporting/cost-reports/${token}`,
      },
    };
  }

  // Action: Create Budget
  if (
    (lower.includes("create") || lower.includes("set")) &&
    lower.includes("budget")
  ) {
    const amtMatch = userMessage.match(/\$?([\d,]+(?:\.\d+)?)/);
    const amount = amtMatch ? amtMatch[1].replace(/,/g, "") : "300000";
    const token = genToken("bdgt");
    const now = new Date().toISOString();
    const rpt = db
      .prepare(
        `SELECT token FROM cost_reports WHERE workspace_token = ? ORDER BY is_default DESC LIMIT 1`
      )
      .get(workspaceToken) as { token: string } | undefined;
    db.prepare(
      `INSERT INTO budgets (token, workspace_token, name, type, unit, cost_report_token, period_cadence, periods_json, created_at)
       VALUES (?, ?, ?, 'cost', 'USD', ?, 'monthly', ?, ?)`
    ).run(
      token,
      workspaceToken,
      `Agent Monthly Cap ($${Number(amount).toLocaleString()})`,
      rpt?.token ?? null,
      JSON.stringify([{ start_at: "2026-12-01", end_at: "2026-12-31", amount }]),
      now
    );
    logAudit(workspaceToken, "create", "Budget", token, `FinOps Agent created Budget $${amount}/mo`);
    return {
      reply: `Created monthly Budget \`${token}\` capped at **$${Number(amount).toLocaleString()} / month** linked to your primary Cost Report.`,
      createdResource: {
        type: "Budget",
        token,
        title: `Agent Monthly Cap ($${Number(amount).toLocaleString()})`,
        url: `/financial-planning?tab=budgets`,
      },
    };
  }

  // Instance pricing query (Northstar demo catalog data!)
  const instMatch = lower.match(/\b([a-z][0-9][a-z0-9]*\.[a-z0-9]+)\b/);
  if (instMatch || lower.includes("instance") || lower.includes("ec2 price") || lower.includes("gpu")) {
    const typed = ec2Instances as Array<{
      instance_type: string;
      vCPU: number;
      memory: number;
      GPU: number;
      GPU_model: string | null;
      network_performance: string;
      pricing: Record<string, { linux?: { ondemand?: string | null; spot_avg?: string | null; pct_savings_od?: number | null } }>;
    }>;
    const hit = instMatch
      ? typed.find((i) => i.instance_type.toLowerCase() === instMatch[1])
      : typed.find((i) => i.instance_type === "g5.12xlarge");
    if (hit) {
      const p = hit.pricing["us-east-1"]?.linux;
      const od = p?.ondemand ? Number(p.ondemand) : 0;
      const monthly = od * 730;
      return {
        reply: `**${hit.instance_type}** (from the live EC2 instance pricing catalog):\n- **Specs:** ${hit.vCPU} vCPU, ${hit.memory} GiB RAM${hit.GPU ? `, ${hit.GPU}x ${hit.GPU_model}` : ""}, Network: ${hit.network_performance}\n- **us-east-1 Linux On-Demand:** \`$${od.toFixed(4)}/hr\` (**~$${monthly.toLocaleString("en-US", { maximumFractionDigits: 0 })}/mo**)\n- **Spot Avg:** ${p?.spot_avg ? `\`$${Number(p.spot_avg).toFixed(4)}/hr\`` : "N/A"}`,
      };
    }
  }

  // Anomalies / Waste / Recommendations query
  if (lower.includes("anomal") || lower.includes("spike") || lower.includes("waste") || lower.includes("saving") || lower.includes("recommend")) {
    const anomalies = db
      .prepare(
        `SELECT provider, service, amount, seven_day_average, status, resources_json FROM anomaly_alerts WHERE workspace_token = ? AND status = 'open'`
      )
      .all(workspaceToken) as Array<{
      provider: string;
      service: string;
      amount: number;
      seven_day_average: number;
      resources_json: string;
    }>;
    const recs = db
      .prepare(
        `SELECT token, service, description, potential_savings FROM recommendations WHERE workspace_token = ? AND status = 'open' ORDER BY potential_savings DESC`
      )
      .all(workspaceToken) as Array<{
      token: string;
      service: string;
      description: string;
      potential_savings: number;
    }>;
    const totalSav = recs.reduce((a, r) => a + r.potential_savings, 0);
    return {
      reply:
        `Found **${anomalies.length} open anomalies** and **${recs.length} optimization opportunities** totaling **$${totalSav.toLocaleString()}/mo** in potential savings:\n\n` +
        anomalies
          .map(
            (a) =>
              `- **Spike:** ${a.provider.toUpperCase()} ${a.service} hit **$${a.amount.toLocaleString()}** (7d avg: $${a.seven_day_average.toLocaleString()})`
          )
          .join("\n") +
        "\n\n**Top Savings:**\n" +
        recs
          .slice(0, 3)
          .map(
            (r) =>
              `- **$${r.potential_savings.toLocaleString()}/mo** — ${r.description} (\`${r.token}\`)`
          )
          .join("\n"),
    };
  }

  // Default: run live cost query from prompt!
  const canvas = generateCanvasFromPrompt(workspaceToken, userMessage);
  const topLines = canvas.rows
    .slice(0, 5)
    .map((r) => {
      const label = Object.entries(r)
        .filter(([k]) => !["accrued_cost", "previous_cost", "change_pct", "share_pct"].includes(k))
        .map(([, v]) => v)
        .join(" / ");
      const val = typeof r.accrued_cost === "number" ? `$${r.accrued_cost.toLocaleString("en-US", { minimumFractionDigits: 2 })}` : `$${r.total_cost ?? 0}`;
      return `- **${label}:** ${val}${r.share_pct != null ? ` (${r.share_pct}%)` : ""}`;
    })
    .join("\n");

  return {
    reply: `${canvas.summary}\n\n${topLines}\n\nYou can also ask me to **create a cost report**, **create a budget**, inspect an **EC2 instance type** (e.g. \`m6i.4xlarge\`), or **show open anomalies & savings**.`,
    table: canvas,
  };
}
