"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, RotateCcw, Sparkles, XCircle } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceContext";
import { formatMoney, ProviderBadge } from "@/components/NorthstarShell";

interface RecommendationItem {
  token: string;
  type: string;
  category: string;
  provider: string;
  provider_account_id: string;
  service: string;
  description: string;
  potential_savings: string;
  resources_affected_count: number;
  status: string;
  resources: Array<{ resource_id: string; current: string; recommended: string; monthly_savings: number }>;
}

export default function RecommendationsPage() {
  const { activeWorkspace } = useWorkspace();
  const [recs, setRecs] = useState<RecommendationItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");

  const loadRecs = async () => {
    const res = await fetch(`/api/v2/recommendations?workspace_token=${activeWorkspace}`);
    if (res.ok) {
      const d = await res.json();
      setRecs(d.recommendations ?? []);
    }
  };

  useEffect(() => {
    void loadRecs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkspace]);

  const updateStatus = async (token: string, status: string) => {
    await fetch(`/api/v2/recommendations?workspace_token=${activeWorkspace}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, status }),
    });
    await loadRecs();
  };

  const openSavings = recs
    .filter((r) => r.status === "open")
    .reduce((acc, r) => acc + Number(r.potential_savings), 0);
  const appliedSavings = recs
    .filter((r) => r.status === "applied")
    .reduce((acc, r) => acc + Number(r.potential_savings), 0);

  const visible = recs.filter((r) => statusFilter === "all" || r.status === statusFilter);

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#7b57ff]" /> Cost Recommendations & Autopilot
          </h1>
          <p className="text-xs text-gray-500">
            Actionable rightsizing, storage migration, Kubernetes idle reclamation, and commitment recommendations
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="text-xs border border-[#e4e5ea] bg-white rounded-md px-3 py-2 font-medium"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="applied">Applied</option>
          <option value="dismissed">Dismissed</option>
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#e4e5ea] rounded-xl p-4">
          <div className="text-xs text-gray-500">Open Monthly Savings Opportunity</div>
          <div className="text-2xl font-bold text-[#6256ff] font-mono-code mt-1">
            {formatMoney(openSavings)}/mo
          </div>
        </div>
        <div className="bg-white border border-[#e4e5ea] rounded-xl p-4">
          <div className="text-xs text-gray-500">Realized / Applied Savings</div>
          <div className="text-2xl font-bold text-emerald-600 font-mono-code mt-1">
            {formatMoney(appliedSavings)}/mo
          </div>
        </div>
        <div className="bg-white border border-[#e4e5ea] rounded-xl p-4">
          <div className="text-xs text-gray-500">Annualized Run-Rate Opportunity</div>
          <div className="text-2xl font-bold text-gray-900 font-mono-code mt-1">
            {formatMoney(openSavings * 12)}/yr
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {visible.map((r) => (
          <div
            key={r.token}
            className="bg-white border border-[#e4e5ea] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="space-y-1.5 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <ProviderBadge provider={r.provider} />
                <span className="text-xs font-semibold text-gray-700">{r.category}</span>
                <span className="text-xs text-gray-400">• {r.service}</span>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                    r.status === "open"
                      ? "bg-amber-50 text-amber-700"
                      : r.status === "applied"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-gray-100 text-gray-500"
                  }`}
                >
                  {r.status}
                </span>
              </div>
              <p className="text-sm font-medium text-gray-900">{r.description}</p>
              <div className="flex flex-wrap gap-2 text-xs font-mono-code text-gray-500">
                {r.resources.map((res, idx) => (
                  <span key={idx} className="bg-gray-50 border border-gray-200 px-2 py-0.5 rounded">
                    {res.resource_id}: {res.current} → {res.recommended}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <div className="text-right">
                <div className="text-lg font-bold text-emerald-700 font-mono-code">
                  {formatMoney(r.potential_savings)}/mo
                </div>
                <div className="text-[11px] text-gray-400">{r.resources_affected_count} affected</div>
              </div>
              <div className="flex items-center gap-1.5">
                {r.status === "open" ? (
                  <>
                    <button
                      onClick={() => updateStatus(r.token, "applied")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Apply
                    </button>
                    <button
                      onClick={() => updateStatus(r.token, "dismissed")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-[#e4e5ea] bg-white hover:bg-gray-50 text-gray-600 text-xs font-medium"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Dismiss
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => updateStatus(r.token, "open")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-[#e4e5ea] bg-white hover:bg-gray-50 text-gray-600 text-xs font-medium"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reopen
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
