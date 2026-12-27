"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { FileText, Plus, Share2 } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceContext";
import { formatMoney, ProviderBadge } from "@/components/NorthstarShell";

interface SummaryRow {
  key: string;
  dimensions: Record<string, string>;
  accruedCost: number;
  previousCost: number;
  changePct: number | null;
}

interface ReportSummary {
  token: string;
  title: string;
  filter: string;
  groupings: string;
  date_interval: string;
  summary?: {
    totalCost: number;
    previousTotalCost: number;
    changePct: number | null;
    timeline: Array<{ bucket: string; total: number }>;
  };
}

interface CoveragePoint {
  bucket: string;
  committed: number;
  on_demand: number;
  total: number;
  coverage_pct: number;
}

function DeltaPill({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-xs text-gray-400">—</span>;
  const pos = pct > 0;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium font-mono-code ${
        pos ? "bg-gray-100 text-gray-800" : "bg-emerald-50 text-emerald-700"
      }`}
    >
      {pos ? `+${pct.toFixed(2)}%` : `${pct.toFixed(2)}%`}
    </span>
  );
}

export default function OverviewPage() {
  const { activeWorkspace } = useWorkspace();
  const [providerRows, setProviderRows] = useState<SummaryRow[]>([]);
  const [accountRows, setAccountRows] = useState<SummaryRow[]>([]);
  const [gcpRows, setGcpRows] = useState<SummaryRow[]>([]);
  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [coverage, setCoverage] = useState<CoveragePoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedShare, setCopiedShare] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetch(`/api/v2/costs?workspace_token=${activeWorkspace}&groupings=provider&date_interval=this_month&date_bin=month`).then((r) => r.json()),
      fetch(`/api/v2/costs?workspace_token=${activeWorkspace}&filter=${encodeURIComponent("costs.provider = 'aws'")}&groupings=account_id&date_interval=this_month&date_bin=month`).then((r) => r.json()),
      fetch(`/api/v2/costs?workspace_token=${activeWorkspace}&filter=${encodeURIComponent("costs.provider = 'gcp'")}&groupings=account_id&date_interval=this_month&date_bin=month`).then((r) => r.json()),
      fetch(`/api/v2/cost_reports?workspace_token=${activeWorkspace}&with_summary=1`).then((r) => r.json()),
      fetch(`/api/v2/financial_commitments?workspace_token=${activeWorkspace}`).then((r) => r.json()),
    ])
      .then(([provData, acctData, gcpData, rptData, commitData]) => {
        if (cancelled) return;
        setProviderRows(provData.breakdown ?? []);
        setAccountRows(acctData.breakdown ?? []);
        setGcpRows(gcpData.breakdown ?? []);
        setReports(rptData.cost_reports ?? []);
        setCoverage(commitData.coverage_timeline ?? []);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeWorkspace]);

  const maxCov = Math.max(1, ...coverage.map((c) => c.total));

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-6">
      {/* Header matching ui-overview.png */}
      <div className="flex items-center justify-between">
        <h1 className="text-[15px] font-semibold text-[#111827]">All Cost Reports</h1>
        <div className="flex items-center gap-2">
          <Link
            href="/reporting"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#e4e5ea] bg-white hover:bg-gray-50 text-xs font-medium text-gray-700"
          >
            <Plus className="w-3.5 h-3.5" /> New Cost Report
          </Link>
          <button
            onClick={() => {
              navigator.clipboard?.writeText(window.location.href);
              setCopiedShare(true);
              setTimeout(() => setCopiedShare(false), 1800);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#e4e5ea] bg-white hover:bg-gray-50 text-xs font-medium text-gray-700"
          >
            <Share2 className="w-3.5 h-3.5" /> {copiedShare ? "Copied Link" : "Share"}
          </button>
        </div>
      </div>

      {/* Top 2x2 Summary Grid (Savings Plan Coverage, Provider Summary, AWS Accounts, GCP/AI Summary) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Savings Plan Coverage */}
        <section className="bg-white border border-[#e4e5ea] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-start justify-between mb-3">
            <div>
              <div className="text-xs text-gray-500">Savings Plans</div>
              <h2 className="text-[17px] font-semibold text-gray-900">Savings Plan Coverage</h2>
            </div>
            <Link
              href="/financial-planning?tab=commitments"
              className="px-3 py-1.5 rounded-md border border-[#e4e5ea] bg-white hover:bg-gray-50 text-xs font-medium text-gray-700"
            >
              View Details
            </Link>
          </div>
          <div className="flex items-center justify-center gap-5 text-xs text-gray-600 mb-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#7ccdf4]" /> Savings Plans
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#fb7185]" /> On Demand
            </span>
          </div>

          {coverage.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-gray-400">
              {loading ? "Loading coverage..." : "No Savings Plans active in this workspace."}
            </div>
          ) : (
            <div className="h-48 flex items-end justify-around gap-3 pt-4 pb-2 border-b border-gray-200 px-4">
              {coverage.map((c) => {
                const committedH = Math.round((c.committed / maxCov) * 145);
                const onDemandH = Math.round((c.on_demand / maxCov) * 145);
                return (
                  <div key={c.bucket} className="flex flex-col items-center gap-1.5 flex-1">
                    <div className="w-10 flex flex-col justify-end h-[150px]" title={`${c.bucket}: Committed ${formatMoney(c.committed)} / On-Demand ${formatMoney(c.on_demand)}`}>
                      <div className="w-full bg-[#fb7185] rounded-t-[2px]" style={{ height: `${onDemandH}px` }} />
                      <div className="w-full bg-[#7ccdf4]" style={{ height: `${committedH}px` }} />
                    </div>
                    <span className="text-[11px] text-gray-500">{c.bucket}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Provider Summary */}
        <section className="bg-white border border-[#e4e5ea] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-start justify-between mb-3">
            <div>
              <div className="text-xs text-gray-500">Providers</div>
              <h2 className="text-[17px] font-semibold text-gray-900">Provider Summary</h2>
            </div>
            <Link
              href="/settings?tab=integrations"
              className="px-3 py-1.5 rounded-md border border-[#e4e5ea] bg-white hover:bg-gray-50 text-xs font-medium text-gray-700"
            >
              Integrations
            </Link>
          </div>
          <div className="max-h-56 overflow-y-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-gray-200 text-gray-600 text-xs">
                  <th className="py-2 text-left font-semibold">Provider</th>
                  <th className="py-2 text-right font-semibold text-[#7b57ff]">This Month ↓</th>
                  <th className="py-2 text-right font-semibold">Last Month</th>
                  <th className="py-2 text-right font-semibold">Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {providerRows.map((row) => (
                  <tr key={row.key} className="hover:bg-gray-50/70">
                    <td className="py-2.5 flex items-center gap-2">
                      <ProviderBadge provider={row.dimensions.provider || row.key} />
                    </td>
                    <td className="py-2.5 text-right font-mono-code font-medium text-gray-900">
                      {formatMoney(row.accruedCost)}
                    </td>
                    <td className="py-2.5 text-right font-mono-code text-gray-600">
                      {formatMoney(row.previousCost)}
                    </td>
                    <td className="py-2.5 text-right">
                      <DeltaPill pct={row.changePct} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* AWS Account Summary */}
        <section className="bg-white border border-[#e4e5ea] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-start justify-between mb-3">
            <div>
              <div className="text-xs text-gray-500">AWS Accounts</div>
              <h2 className="text-[17px] font-semibold text-gray-900">Account Summary</h2>
            </div>
            <Link
              href="/reporting/cost-reports/rprt_aws_service02"
              className="px-3 py-1.5 rounded-md border border-[#e4e5ea] bg-white hover:bg-gray-50 text-xs font-medium text-gray-700"
            >
              View All Accounts
            </Link>
          </div>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-gray-200 text-gray-600 text-xs">
                <th className="py-2 text-left font-semibold">Account</th>
                <th className="py-2 text-right font-semibold text-[#7b57ff]">This Month ↓</th>
                <th className="py-2 text-right font-semibold">Last Month</th>
                <th className="py-2 text-right font-semibold">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {accountRows.map((row) => (
                <tr key={row.key} className="hover:bg-gray-50/70">
                  <td className="py-2.5 flex items-center gap-2 font-medium text-gray-800">
                    <ProviderBadge provider="aws" />
                    <span>{row.dimensions.account_id || row.key}</span>
                  </td>
                  <td className="py-2.5 text-right font-mono-code font-medium text-gray-900">
                    {formatMoney(row.accruedCost)}
                  </td>
                  <td className="py-2.5 text-right font-mono-code text-gray-600">
                    {formatMoney(row.previousCost)}
                  </td>
                  <td className="py-2.5 text-right">
                    <DeltaPill pct={row.changePct} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* GCP Projects Summary */}
        <section className="bg-white border border-[#e4e5ea] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-start justify-between mb-3">
            <div>
              <div className="text-xs text-gray-500">GCP Projects</div>
              <h2 className="text-[17px] font-semibold text-gray-900">Project Summary</h2>
            </div>
            <Link
              href="/active-resources"
              className="px-3 py-1.5 rounded-md border border-[#e4e5ea] bg-white hover:bg-gray-50 text-xs font-medium text-gray-700"
            >
              View All Projects
            </Link>
          </div>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-gray-200 text-gray-600 text-xs">
                <th className="py-2 text-left font-semibold">Project</th>
                <th className="py-2 text-right font-semibold text-[#7b57ff]">This Month ↓</th>
                <th className="py-2 text-right font-semibold">Last Month</th>
                <th className="py-2 text-right font-semibold">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {gcpRows.map((row) => (
                <tr key={row.key} className="hover:bg-gray-50/70">
                  <td className="py-2.5 flex items-center gap-2 font-medium text-gray-800">
                    <ProviderBadge provider="gcp" />
                    <span>{row.dimensions.account_id || row.key}</span>
                  </td>
                  <td className="py-2.5 text-right font-mono-code font-medium text-gray-900">
                    {formatMoney(row.accruedCost)}
                  </td>
                  <td className="py-2.5 text-right font-mono-code text-gray-600">
                    {formatMoney(row.previousCost)}
                  </td>
                  <td className="py-2.5 text-right">
                    <DeltaPill pct={row.changePct} />
                  </td>
                </tr>
              ))}
              {gcpRows.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-xs text-gray-400">
                    No GCP projects in this workspace.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </div>

      {/* Cost Reports Summary Cards */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[15px] font-semibold text-gray-900">Cost Reports</h2>
          <Link href="/reporting" className="text-xs font-medium text-[#7b57ff] hover:underline">
            View all in Reporting →
          </Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {reports.map((rpt) => {
            const tl = rpt.summary?.timeline ?? [];
            const maxBar = Math.max(1, ...tl.map((t) => t.total));
            return (
              <Link
                key={rpt.token}
                href={`/reporting/cost-reports/${rpt.token}`}
                className="bg-white border border-[#e4e5ea] hover:border-[#7b57ff] rounded-xl p-4 transition flex flex-col justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-md bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <FileText className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-gray-900 truncate">
                        {rpt.title}
                      </div>
                      <div className="text-[11px] text-gray-400 truncate font-mono-code">
                        {rpt.filter || "All providers"}
                      </div>
                    </div>
                  </div>
                </div>
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-lg font-bold text-gray-900 font-mono-code">
                      {formatMoney(rpt.summary?.totalCost ?? 0)}
                    </span>
                    <DeltaPill pct={rpt.summary?.changePct ?? null} />
                  </div>
                  <div className="mt-3 h-10 flex items-end gap-1">
                    {tl.slice(-8).map((pt) => (
                      <div
                        key={pt.bucket}
                        className="flex-1 bg-[#64d8c0] rounded-t-[2px]"
                        style={{ height: `${Math.max(4, Math.round((pt.total / maxBar) * 38))}px` }}
                        title={`${pt.bucket}: ${formatMoney(pt.total)}`}
                      />
                    ))}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
