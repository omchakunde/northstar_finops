"use client";

import React, { useEffect, useState } from "react";
import { Boxes, Download } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceContext";
import { formatMoney } from "@/components/NorthstarShell";

interface K8sRow {
  dimension: string;
  pod_count: number;
  total_cost: number;
  idle_cost: number;
  used_cost: number;
  cpu_efficiency: number;
  memory_efficiency: number;
}

export default function KubernetesPage() {
  const { activeWorkspace } = useWorkspace();
  const [groupBy, setGroupBy] = useState("namespace");
  const [breakdown, setBreakdown] = useState<K8sRow[]>([]);
  const [daily, setDaily] = useState<Array<{ date: string; total_cost: number; idle_cost: number; used_cost: number }>>([]);
  const [clusters, setClusters] = useState<string[]>([]);

  useEffect(() => {
    fetch(`/api/v2/kubernetes_efficiency_reports?workspace_token=${activeWorkspace}&group_by=${groupBy}`)
      .then((r) => r.json())
      .then((d) => {
        setBreakdown(d.breakdown ?? []);
        setDaily(d.daily ?? []);
        setClusters(d.clusters ?? []);
      })
      .catch(() => {});
  }, [activeWorkspace, groupBy]);

  const totalCost = breakdown.reduce((a, r) => a + r.total_cost, 0);
  const totalIdle = breakdown.reduce((a, r) => a + r.idle_cost, 0);
  const totalUsed = breakdown.reduce((a, r) => a + r.used_cost, 0);
  const effPct = totalCost > 0 ? ((totalUsed / totalCost) * 100).toFixed(1) : "0.0";
  const maxDay = Math.max(1, ...daily.map((d) => d.total_cost));

  const exportCsv = () => {
    const header = "dimension,pods,total_cost,used_cost,idle_cost,cpu_efficiency,memory_efficiency";
    const rows = breakdown.map((r) =>
      [r.dimension, r.pod_count, r.total_cost, r.used_cost, r.idle_cost, r.cpu_efficiency, r.memory_efficiency].join(",")
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `northstar-kubernetes-${groupBy}.csv`;
    a.click();
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Kubernetes Efficiency</h1>
          <p className="text-xs text-gray-500">
            Cluster, namespace, controller, and pod cost allocation with CPU/Memory idle waste tracking
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value)}
            className="text-xs border border-[#e4e5ea] bg-white rounded-md px-3 py-2 font-medium"
          >
            <option value="namespace">Group by Namespace</option>
            <option value="controller">Group by Controller</option>
            <option value="cluster_id">Group by Cluster</option>
            <option value="category">Group by Category</option>
            <option value="pod">Group by Pod</option>
          </select>
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#e4e5ea] bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#e4e5ea] rounded-xl p-4">
          <div className="text-xs text-gray-500">30-Day K8s Spend</div>
          <div className="text-2xl font-bold text-gray-900 font-mono-code mt-1">{formatMoney(totalCost)}</div>
        </div>
        <div className="bg-white border border-[#e4e5ea] rounded-xl p-4">
          <div className="text-xs text-gray-500">Utilized Compute</div>
          <div className="text-2xl font-bold text-emerald-600 font-mono-code mt-1">{formatMoney(totalUsed)}</div>
        </div>
        <div className="bg-white border border-[#e4e5ea] rounded-xl p-4">
          <div className="text-xs text-gray-500">Idle Waste</div>
          <div className="text-2xl font-bold text-rose-600 font-mono-code mt-1">{formatMoney(totalIdle)}</div>
        </div>
        <div className="bg-white border border-[#e4e5ea] rounded-xl p-4">
          <div className="text-xs text-gray-500">Cluster Efficiency ({clusters.length})</div>
          <div className="text-2xl font-bold text-[#6256ff] font-mono-code mt-1">{effPct}%</div>
        </div>
      </div>

      {/* Used vs Idle Stacked Daily Chart */}
      <div className="bg-white border border-[#e4e5ea] rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
            <Boxes className="w-4 h-4 text-[#7b57ff]" /> Daily Utilized vs Idle Cost
          </h2>
          <div className="flex items-center gap-4 text-xs text-gray-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#64d8c0]" /> Used Cost
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#fb7185]" /> Idle Waste
            </span>
          </div>
        </div>
        <div className="h-44 flex items-end gap-1 pt-4 border-b border-gray-200">
          {daily.map((d) => {
            const usedH = Math.round((d.used_cost / maxDay) * 145);
            const idleH = Math.round((d.idle_cost / maxDay) * 145);
            return (
              <div
                key={d.date}
                className="flex-1 flex flex-col justify-end h-[150px]"
                title={`${d.date}: Used ${formatMoney(d.used_cost)} / Idle ${formatMoney(d.idle_cost)}`}
              >
                <div className="w-full bg-[#fb7185] rounded-t-[2px]" style={{ height: `${idleH}px` }} />
                <div className="w-full bg-[#64d8c0]" style={{ height: `${usedH}px` }} />
              </div>
            );
          })}
        </div>
      </div>

      {/* Breakdown Table */}
      <div className="bg-white border border-[#e4e5ea] rounded-xl overflow-hidden">
        <table className="w-full text-[13px]">
          <thead className="bg-gray-50 border-b border-[#e4e5ea] text-xs text-gray-600">
            <tr>
              <th className="px-4 py-2.5 text-left font-semibold capitalize">{groupBy.replace("_", " ")}</th>
              <th className="px-4 py-2.5 text-right font-semibold">Pods</th>
              <th className="px-4 py-2.5 text-right font-semibold">CPU Eff.</th>
              <th className="px-4 py-2.5 text-right font-semibold">Mem Eff.</th>
              <th className="px-4 py-2.5 text-right font-semibold">Used Cost</th>
              <th className="px-4 py-2.5 text-right font-semibold text-rose-600">Idle Cost</th>
              <th className="px-4 py-2.5 text-right font-semibold">Total Cost</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {breakdown.map((r) => (
              <tr key={r.dimension} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-semibold text-gray-900">{r.dimension}</td>
                <td className="px-4 py-3 text-right font-mono-code text-gray-600">{r.pod_count}</td>
                <td className="px-4 py-3 text-right font-mono-code">{r.cpu_efficiency}%</td>
                <td className="px-4 py-3 text-right font-mono-code">{r.memory_efficiency}%</td>
                <td className="px-4 py-3 text-right font-mono-code text-emerald-700">{formatMoney(r.used_cost)}</td>
                <td className="px-4 py-3 text-right font-mono-code text-rose-600">{formatMoney(r.idle_cost)}</td>
                <td className="px-4 py-3 text-right font-mono-code font-bold text-gray-900">
                  {formatMoney(r.total_cost)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
