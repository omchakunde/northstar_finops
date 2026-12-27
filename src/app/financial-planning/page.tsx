"use client";

import React, { useEffect, useState } from "react";
import { Calculator, PiggyBank, Plus, Shield, Trash2 } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceContext";
import { formatMoney, ProviderBadge } from "@/components/NorthstarShell";

interface BudgetItem {
  token: string;
  name: string;
  period_cadence: string;
  performance: Array<{ date: string; end_at: string; budgeted: number; actual: number; pct_used: number }>;
}

interface CommitmentItem {
  token: string;
  commitment_type: string;
  provider: string;
  service: string;
  instance_family: string;
  region: string;
  term_months: number;
  payment_option: string;
  hourly_commitment: number;
  utilization_pct: number;
  coverage_pct: number;
  monthly_savings: number;
  expires_at: string;
}

interface ScenarioItem {
  token: string;
  title: string;
  provider: string;
  service: string;
  periods: Array<{
    period: string;
    baseline_monthly: number;
    discount_pct: number;
    growth_pct: number;
    projected_monthly: number;
  }>;
}

export default function FinancialPlanningPage() {
  const { activeWorkspace } = useWorkspace();
  const [tab, setTab] = useState<"budgets" | "commitments" | "scenarios">("budgets");
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
  const [commitments, setCommitments] = useState<CommitmentItem[]>([]);
  const [scenarios, setScenarios] = useState<ScenarioItem[]>([]);

  // New Budget
  const [bName, setBName] = useState("");
  const [bAmt, setBAmt] = useState("250000");

  // New Scenario
  const [sTitle, setSTitle] = useState("");
  const [sBase, setSBase] = useState("150000");
  const [sDisc, setSDisc] = useState("20");
  const [sGrowth, setSGrowth] = useState("4");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t === "commitments" || t === "scenarios") setTab(t);
    }
  }, []);

  const loadAll = async () => {
    const [bRes, cRes, sRes] = await Promise.all([
      fetch(`/api/v2/budgets?workspace_token=${activeWorkspace}`).then((r) => r.json()),
      fetch(`/api/v2/financial_commitments?workspace_token=${activeWorkspace}`).then((r) => r.json()),
      fetch(`/api/v2/scenario_models?workspace_token=${activeWorkspace}`).then((r) => r.json()),
    ]);
    setBudgets(bRes.budgets ?? []);
    setCommitments(cRes.financial_commitments ?? []);
    setScenarios(sRes.scenario_models ?? []);
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkspace]);

  const createBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bName.trim()) return;
    await fetch(`/api/v2/budgets?workspace_token=${activeWorkspace}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: bName.trim(),
        periods: [{ start_at: "2026-12-01", end_at: "2026-12-31", amount: bAmt }],
      }),
    });
    setBName("");
    await loadAll();
  };

  const createScenario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sTitle.trim()) return;
    await fetch(`/api/v2/scenario_models?workspace_token=${activeWorkspace}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: sTitle.trim(),
        baseline_monthly: Number(sBase),
        discount_pct: Number(sDisc),
        growth_pct: Number(sGrowth),
      }),
    });
    setSTitle("");
    await loadAll();
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-5">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Financial Planning</h1>
        <p className="text-xs text-gray-500">
          Budgets & burn-rate tracking, Savings Plans / RI Commitments, and Scenario Modeling
        </p>
      </div>

      <div className="flex items-center gap-6 border-b border-[#e4e5ea] text-[13px] font-medium">
        {[
          { id: "budgets", label: `Budgets (${budgets.length})`, icon: PiggyBank },
          { id: "commitments", label: `Financial Commitments (${commitments.length})`, icon: Shield },
          { id: "scenarios", label: `Scenario Models (${scenarios.length})`, icon: Calculator },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as typeof tab)}
            className={`pb-2.5 inline-flex items-center gap-1.5 border-b-2 transition ${
              tab === t.id ? "border-[#7b57ff] text-[#6256ff]" : "border-transparent text-gray-500"
            }`}
          >
            <t.icon className="w-3.5 h-3.5" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "budgets" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            {budgets.map((b) => (
              <div key={b.token} className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">{b.name}</h3>
                    <div className="text-[11px] text-gray-400 font-mono-code">{b.token} • {b.period_cadence}</div>
                  </div>
                  <button
                    onClick={async () => {
                      await fetch(`/api/v2/budgets?token=${b.token}`, { method: "DELETE" });
                      await loadAll();
                    }}
                    className="text-gray-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="space-y-2.5">
                  {b.performance.map((p) => {
                    const over = p.pct_used > 100;
                    return (
                      <div key={p.date} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-gray-700">
                            {p.date} → {p.end_at}
                          </span>
                          <span className="font-mono-code">
                            <strong className={over ? "text-rose-600" : "text-gray-900"}>
                              {formatMoney(p.actual)}
                            </strong>{" "}
                            / {formatMoney(p.budgeted)} ({p.pct_used}%)
                          </span>
                        </div>
                        <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${over ? "bg-rose-500" : p.pct_used > 85 ? "bg-amber-500" : "bg-[#7b57ff]"}`}
                            style={{ width: `${Math.min(100, p.pct_used)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={createBudget} className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-gray-900">Create Monthly Budget</h3>
            <input
              required
              value={bName}
              onChange={(e) => setBName(e.target.value)}
              placeholder="Budget name (e.g. Data Platform Q1)"
              className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-2"
            />
            <input
              required
              type="number"
              value={bAmt}
              onChange={(e) => setBAmt(e.target.value)}
              placeholder="Monthly USD Cap"
              className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-2 font-mono-code"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-md bg-[#7b57ff] text-white text-xs font-semibold hover:bg-[#6256ff] inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Create Budget
            </button>
          </form>
        </div>
      )}

      {tab === "commitments" && (
        <div className="bg-white border border-[#e4e5ea] rounded-xl overflow-hidden">
          <table className="w-full text-[13px]">
            <thead className="bg-gray-50 border-b border-[#e4e5ea] text-xs text-gray-600">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Commitment</th>
                <th className="px-4 py-2.5 text-left font-semibold">Provider</th>
                <th className="px-4 py-2.5 text-left font-semibold">Family / Scope</th>
                <th className="px-4 py-2.5 text-right font-semibold">Hourly</th>
                <th className="px-4 py-2.5 text-right font-semibold">Utilization</th>
                <th className="px-4 py-2.5 text-right font-semibold">Coverage</th>
                <th className="px-4 py-2.5 text-right font-semibold">Monthly Savings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {commitments.map((c) => (
                <tr key={c.token} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-semibold text-gray-900">
                    {c.commitment_type}
                    <div className="text-[11px] font-normal text-gray-400">
                      {c.term_months}m • {c.payment_option} • Expires {c.expires_at}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <ProviderBadge provider={c.provider} />
                  </td>
                  <td className="px-4 py-3 text-gray-700 font-mono-code text-xs">
                    {c.instance_family} ({c.region})
                  </td>
                  <td className="px-4 py-3 text-right font-mono-code">${c.hourly_commitment}/hr</td>
                  <td className="px-4 py-3 text-right font-mono-code text-emerald-700 font-semibold">
                    {c.utilization_pct}%
                  </td>
                  <td className="px-4 py-3 text-right font-mono-code text-[#6256ff] font-semibold">
                    {c.coverage_pct}%
                  </td>
                  <td className="px-4 py-3 text-right font-mono-code font-bold text-emerald-700">
                    {formatMoney(c.monthly_savings)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "scenarios" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            {scenarios.map((s) => (
              <div key={s.token} className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">{s.title}</h3>
                    <div className="text-xs text-gray-500">
                      {s.provider.toUpperCase()} • {s.service}
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      await fetch(`/api/v2/scenario_models?token=${s.token}`, { method: "DELETE" });
                      await loadAll();
                    }}
                    className="text-gray-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-gray-500">
                      <th className="py-1.5 text-left">Period</th>
                      <th className="py-1.5 text-right">Baseline / mo</th>
                      <th className="py-1.5 text-right">Discount %</th>
                      <th className="py-1.5 text-right">Projected / mo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 font-mono-code">
                    {s.periods.map((p) => (
                      <tr key={p.period}>
                        <td className="py-2 font-sans font-medium text-gray-800">{p.period}</td>
                        <td className="py-2 text-right text-gray-600">{formatMoney(p.baseline_monthly)}</td>
                        <td className="py-2 text-right text-emerald-700">-{p.discount_pct}%</td>
                        <td className="py-2 text-right font-bold text-[#6256ff]">
                          {formatMoney(p.projected_monthly)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>

          <form onSubmit={createScenario} className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-gray-900">New Scenario Model</h3>
            <input
              required
              value={sTitle}
              onChange={(e) => setSTitle(e.target.value)}
              placeholder="Scenario title (e.g. Spot + EDP)"
              className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-2"
            />
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[10px] text-gray-500">Baseline $</label>
                <input
                  type="number"
                  value={sBase}
                  onChange={(e) => setSBase(e.target.value)}
                  className="w-full text-xs border border-[#e4e5ea] rounded px-2 py-1.5"
                />
              </div>
              <div>
                <label className="text-[10px] text-gray-500">Discount %</label>
                <input
                  type="number"
                  value={sDisc}
                  onChange={(e) => setSDisc(e.target.value)}
                  className="w-full text-xs border border-[#e4e5ea] rounded px-2 py-1.5"
                />
              </div>
              <div>
                <label className="text-[10px] text-gray-500">QoQ Growth %</label>
                <input
                  type="number"
                  value={sGrowth}
                  onChange={(e) => setSGrowth(e.target.value)}
                  className="w-full text-xs border border-[#e4e5ea] rounded px-2 py-1.5"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2 rounded-md bg-[#7b57ff] text-white text-xs font-semibold hover:bg-[#6256ff]"
            >
              Simulate Scenario
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
