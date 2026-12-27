"use client";

import React, { useEffect, useState } from "react";
import { Cpu, DollarSign, Plus, Upload } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceContext";
import { formatMoney, ProviderBadge } from "@/components/NorthstarShell";

interface TokenRow {
  provider: string;
  model: string;
  feature: string;
  team_tag: string;
  requests: number;
  input_tokens: number;
  output_tokens: number;
  cached_tokens: number;
  total_cost: number;
}

interface BusinessMetricItem {
  token: string;
  title: string;
  import_type: string;
  unit_costs: Array<{ date: string; cost: number; metric_amount: number; unit_cost: number }>;
}

export default function TokenomicsPage() {
  const { activeWorkspace } = useWorkspace();
  const [byModel, setByModel] = useState<TokenRow[]>([]);
  const [daily, setDaily] = useState<Array<{ date: string; total_tokens: number; cost_amount: number }>>([]);
  const [metrics, setMetrics] = useState<BusinessMetricItem[]>([]);

  const [modelName, setModelName] = useState("gpt-4o");
  const [featureName, setFeatureName] = useState("support-triage");
  const [tokensIn, setTokensIn] = useState("1500000");
  const [costAmt, setCostAmt] = useState("24.50");

  const [bmTitle, setBmTitle] = useState("");
  const [bmCsv, setBmCsv] = useState("date,amount,label\n2026-10-01,420000,prod\n2026-11-01,465000,prod\n2026-12-01,510000,prod");

  const loadData = async () => {
    const [tRes, bRes] = await Promise.all([
      fetch(`/api/tokenomics?workspace_token=${activeWorkspace}`).then((r) => r.json()),
      fetch(`/api/v2/business_metrics?workspace_token=${activeWorkspace}`).then((r) => r.json()),
    ]);
    setByModel(tRes.by_model ?? []);
    setDaily(tRes.daily ?? []);
    setMetrics(bRes.business_metrics ?? []);
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkspace]);

  const totalCost = byModel.reduce((a, r) => a + r.total_cost, 0);
  const totalIn = byModel.reduce((a, r) => a + r.input_tokens, 0);
  const totalOut = byModel.reduce((a, r) => a + r.output_tokens, 0);
  const totalCached = byModel.reduce((a, r) => a + r.cached_tokens, 0);
  const cacheRate = totalIn > 0 ? ((totalCached / totalIn) * 100).toFixed(1) : "0.0";
  const maxDaily = Math.max(1, ...daily.map((d) => d.cost_amount));

  const logUsage = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch(`/api/tokenomics?workspace_token=${activeWorkspace}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: modelName.includes("claude") ? "anthropic" : "open_ai",
        model: modelName,
        feature: featureName,
        input_tokens: Number(tokensIn),
        output_tokens: Math.round(Number(tokensIn) * 0.25),
        cost_amount: Number(costAmt),
      }),
    });
    await loadData();
  };

  const uploadMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bmTitle.trim()) return;
    await fetch(`/api/v2/business_metrics?workspace_token=${activeWorkspace}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: bmTitle.trim(),
        cost_report_token: "rprt_all_resources01",
        unit_scale: "per_unit",
        csv: bmCsv,
      }),
    });
    setBmTitle("");
    await loadData();
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Tokenomics & Unit Costs</h1>
          <p className="text-xs text-gray-500">
            LLM Token Attribution across OpenAI, Anthropic, AWS Bedrock + Business Metrics Unit Economics
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#e4e5ea] rounded-xl p-4">
          <div className="text-xs text-gray-500">30-Day LLM Spend</div>
          <div className="text-2xl font-bold text-gray-900 font-mono-code mt-1">{formatMoney(totalCost)}</div>
        </div>
        <div className="bg-white border border-[#e4e5ea] rounded-xl p-4">
          <div className="text-xs text-gray-500">Input + Output Tokens</div>
          <div className="text-2xl font-bold text-gray-900 font-mono-code mt-1">
            {((totalIn + totalOut) / 1_000_000_000).toFixed(2)}B
          </div>
        </div>
        <div className="bg-white border border-[#e4e5ea] rounded-xl p-4">
          <div className="text-xs text-gray-500">Prompt Cache Hit Ratio</div>
          <div className="text-2xl font-bold text-emerald-600 font-mono-code mt-1">{cacheRate}%</div>
        </div>
        <div className="bg-white border border-[#e4e5ea] rounded-xl p-4">
          <div className="text-xs text-gray-500">Tracked Models / Features</div>
          <div className="text-2xl font-bold text-[#6256ff] font-mono-code mt-1">{byModel.length}</div>
        </div>
      </div>

      {/* Daily Spend Bars + Log Token Event */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-[#e4e5ea] rounded-xl p-5">
          <h2 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#7b57ff]" /> Daily AI Token Spend (Last 30 Days)
          </h2>
          <div className="h-44 flex items-end gap-1 pt-4 border-b border-gray-200">
            {daily.map((d) => (
              <div
                key={d.date}
                className="flex-1 bg-[#7b57ff] hover:bg-[#6256ff] rounded-t-[2px] transition"
                style={{ height: `${Math.max(4, Math.round((d.cost_amount / maxDaily) * 145))}px` }}
                title={`${d.date}: ${formatMoney(d.cost_amount)} (${(d.total_tokens / 1e6).toFixed(1)}M tokens)`}
              />
            ))}
          </div>
        </div>

        <form onSubmit={logUsage} className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-gray-900">Ingest LLM Telemetry Batch</h3>
          <input
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
            placeholder="Model (gpt-4o, claude-sonnet-4)"
            className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-1.5"
          />
          <input
            value={featureName}
            onChange={(e) => setFeatureName(e.target.value)}
            placeholder="Feature tag"
            className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-1.5"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              value={tokensIn}
              onChange={(e) => setTokensIn(e.target.value)}
              placeholder="Input tokens"
              className="text-xs border border-[#e4e5ea] rounded-md px-3 py-1.5"
            />
            <input
              type="number"
              step="0.01"
              value={costAmt}
              onChange={(e) => setCostAmt(e.target.value)}
              placeholder="Cost USD"
              className="text-xs border border-[#e4e5ea] rounded-md px-3 py-1.5"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2 rounded-md bg-[#7b57ff] text-white text-xs font-semibold hover:bg-[#6256ff] inline-flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Record Token Batch
          </button>
        </form>
      </div>

      {/* Model Attribution Table */}
      <div className="bg-white border border-[#e4e5ea] rounded-xl overflow-hidden">
        <table className="w-full text-[13px]">
          <thead className="bg-gray-50 border-b border-[#e4e5ea] text-xs text-gray-600">
            <tr>
              <th className="px-4 py-2.5 text-left font-semibold">Provider</th>
              <th className="px-4 py-2.5 text-left font-semibold">Model</th>
              <th className="px-4 py-2.5 text-left font-semibold">Feature</th>
              <th className="px-4 py-2.5 text-right font-semibold">Requests</th>
              <th className="px-4 py-2.5 text-right font-semibold">Input Tokens</th>
              <th className="px-4 py-2.5 text-right font-semibold">Cached</th>
              <th className="px-4 py-2.5 text-right font-semibold">Total Cost</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {byModel.map((row, idx) => (
              <tr key={idx} className="hover:bg-gray-50">
                <td className="px-4 py-2.5">
                  <ProviderBadge provider={row.provider} />
                </td>
                <td className="px-4 py-2.5 font-semibold text-gray-900">{row.model}</td>
                <td className="px-4 py-2.5 text-gray-600">{row.feature}</td>
                <td className="px-4 py-2.5 text-right font-mono-code">{row.requests.toLocaleString()}</td>
                <td className="px-4 py-2.5 text-right font-mono-code">{(row.input_tokens / 1e6).toFixed(1)}M</td>
                <td className="px-4 py-2.5 text-right font-mono-code text-emerald-600">
                  {(row.cached_tokens / 1e6).toFixed(1)}M
                </td>
                <td className="px-4 py-2.5 text-right font-mono-code font-semibold text-gray-900">
                  {formatMoney(row.total_cost)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Business Metrics & Unit Costs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-emerald-600" /> Business Metrics & Unit Costs
          </h2>
          {metrics.map((bm) => (
            <div key={bm.token} className="border border-gray-200 rounded-lg p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-gray-900">{bm.title}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-600 font-mono-code">
                  {bm.import_type}
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs">
                {bm.unit_costs.slice(-6).map((uc) => (
                  <div key={uc.date} className="bg-[#f9fafb] rounded p-2 border border-gray-100">
                    <div className="text-[10px] text-gray-400">{uc.date}</div>
                    <div className="font-mono-code font-bold text-[#6256ff]">${uc.unit_cost.toFixed(4)}</div>
                    <div className="text-[10px] text-gray-500">
                      {uc.metric_amount.toLocaleString()} units
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={uploadMetric} className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
            <Upload className="w-4 h-4 text-[#7b57ff]" /> Import Business Metric CSV
          </h3>
          <input
            required
            value={bmTitle}
            onChange={(e) => setBmTitle(e.target.value)}
            placeholder="Metric title (e.g. Paid Tenants)"
            className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-1.5"
          />
          <textarea
            rows={5}
            value={bmCsv}
            onChange={(e) => setBmCsv(e.target.value)}
            className="w-full text-xs font-mono-code border border-[#e4e5ea] rounded-md p-2"
          />
          <button
            type="submit"
            className="w-full py-2 rounded-md bg-[#7b57ff] text-white text-xs font-semibold hover:bg-[#6256ff]"
          >
            Import & Compute Unit Cost
          </button>
        </form>
      </div>
    </div>
  );
}
