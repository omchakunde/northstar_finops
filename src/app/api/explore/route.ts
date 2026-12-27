import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const q = (new URL(req.url).searchParams.get("q") || "").toLowerCase();
  const db = getDb();

  const staticPages = [
    { kind: "Page", title: "Overview", subtitle: "Executive multi-cloud summary", href: "/" },
    { kind: "Page", title: "FinOps Agent", subtitle: "AI assistant for cloud spend & waste", href: "/agent" },
    { kind: "Page", title: "Cost Reports", subtitle: "Explore and filter cloud spend with VQL", href: "/reporting" },
    { kind: "Page", title: "Dashboards", subtitle: "Custom multi-widget executive boards", href: "/reporting?tab=dashboards" },
    { kind: "Page", title: "Canvas", subtitle: "Natural-language report generator", href: "/reporting?tab=canvases" },
    { kind: "Page", title: "Tokenomics", subtitle: "LLM token & AI inference attribution", href: "/tokenomics" },
    { kind: "Page", title: "Active Resources", subtitle: "Per-resource inventory & cost tables", href: "/active-resources" },
    { kind: "Page", title: "Kubernetes Efficiency", subtitle: "Cluster, namespace & idle pod spend", href: "/kubernetes" },
    { kind: "Page", title: "Financial Planning", subtitle: "Budgets, Savings Plans & Scenario Models", href: "/financial-planning" },
    { kind: "Page", title: "Recommendations (Autopilot)", subtitle: "Rightsizing & waste remediation", href: "/recommendations" },
    { kind: "Page", title: "Issues & Anomalies", subtitle: "Spend spikes, Cost Alerts & Network Flow", href: "/issues" },
    { kind: "Page", title: "Instance Pricing Explorer", subtitle: "EC2, RDS, Azure, and GCP", href: "/instances" },
    { kind: "Page", title: "Virtual Tags & Cost Allocation", subtitle: "Dynamic VQL rules & shared cost splits", href: "/settings?tab=virtual-tags" },
    { kind: "Page", title: "Integrations & CSV Upload", subtitle: "58 providers + FOCUS/CUR ingestion", href: "/settings?tab=integrations" },
    { kind: "Page", title: "MSP Invoicing & Billing Rules", subtitle: "Managed accounts, markups & invoices", href: "/settings?tab=msp" },
    { kind: "Page", title: "API V2 Explorer", subtitle: "262 OpenAPI v3 operations & live tester", href: "/api-docs" },
  ];

  const reports = (
    db.prepare("SELECT token, title, filter FROM cost_reports WHERE workspace_token = ?").all(ws) as Array<{
      token: string;
      title: string;
      filter: string;
    }>
  ).map((r) => ({
    kind: "Cost Report",
    title: r.title,
    subtitle: r.filter || "All connected providers",
    href: `/reporting/cost-reports/${r.token}`,
  }));

  const dashboards = (
    db.prepare("SELECT token, title FROM dashboards WHERE workspace_token = ?").all(ws) as Array<{
      token: string;
      title: string;
    }>
  ).map((d) => ({
    kind: "Dashboard",
    title: d.title,
    subtitle: d.token,
    href: `/reporting?tab=dashboards&token=${d.token}`,
  }));

  const canvases = (
    db.prepare("SELECT token, title FROM canvases WHERE workspace_token = ?").all(ws) as Array<{
      token: string;
      title: string;
    }>
  ).map((c) => ({
    kind: "Canvas",
    title: c.title,
    subtitle: c.token,
    href: `/reporting?tab=canvases&token=${c.token}`,
  }));

  const vtags = (
    db.prepare("SELECT token, key FROM virtual_tag_configs WHERE workspace_token = ?").all(ws) as Array<{
      token: string;
      key: string;
    }>
  ).map((v) => ({
    kind: "Virtual Tag",
    title: `tag:${v.key}`,
    subtitle: v.token,
    href: `/settings?tab=virtual-tags`,
  }));

  const all = [...staticPages, ...reports, ...dashboards, ...canvases, ...vtags];
  const items = q
    ? all.filter(
        (it) =>
          it.title.toLowerCase().includes(q) ||
          it.subtitle.toLowerCase().includes(q) ||
          it.kind.toLowerCase().includes(q)
      )
    : all.slice(0, 18);

  return jsonOk({ items });
}
