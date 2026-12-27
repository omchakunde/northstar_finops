"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, Server } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceContext";
import { formatMoney, ProviderBadge } from "@/components/NorthstarShell";

interface ResourceItem {
  token: string;
  uuid: string;
  type: string;
  label: string;
  provider: string;
  account_id: string;
  region: string;
  metadata: { service?: string; six_month_cost?: number; instance_type?: string };
  tags: Record<string, string>;
}

export default function ActiveResourcesPage() {
  const { activeWorkspace } = useWorkspace();
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [reports, setReports] = useState<Array<{ token: string; title: string; columns: string[] }>>([]);
  const [q, setQ] = useState("");
  const [provider, setProvider] = useState("all");
  const [selected, setSelected] = useState<ResourceItem | null>(null);
  const [newRptTitle, setNewRptTitle] = useState("");

  const loadData = async () => {
    const res = await fetch(
      `/api/v2/resources?workspace_token=${activeWorkspace}&q=${encodeURIComponent(q)}&provider=${provider}`
    );
    if (!res.ok) return;
    const d = await res.json();
    setResources(d.resources ?? []);
    setReports(d.resource_reports ?? []);
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkspace, q, provider]);

  const createResourceReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRptTitle.trim()) return;
    await fetch(`/api/v2/resources?workspace_token=${activeWorkspace}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newRptTitle.trim() }),
    });
    setNewRptTitle("");
    await loadData();
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Active Resources & Resource Reports</h1>
          <p className="text-xs text-gray-500">
            Per-resource inventory, metadata, provider tags, and accrued spend across your workspace
          </p>
        </div>
        <form onSubmit={createResourceReport} className="flex items-center gap-2">
          <input
            value={newRptTitle}
            onChange={(e) => setNewRptTitle(e.target.value)}
            placeholder="Save Resource Report title..."
            className="text-xs border border-[#e4e5ea] rounded-md px-3 py-1.5 bg-white"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#7b57ff] text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> Save View
          </button>
        </form>
      </div>

      {reports.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {reports.map((rr) => (
            <span
              key={rr.token}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#e4e5ea] text-xs font-medium text-gray-700"
            >
              <Server className="w-3 h-3 text-[#7b57ff]" /> {rr.title}
            </span>
          ))}
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap gap-3">
        <div className="flex-1 min-w-[240px] relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search resource name, ARN, ID, or type..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#e4e5ea] rounded-lg focus:outline-none focus:border-[#7b57ff]"
          />
        </div>
        <select
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
          className="text-xs bg-white border border-[#e4e5ea] rounded-lg px-3 py-2"
        >
          <option value="all">All Providers</option>
          <option value="aws">AWS</option>
          <option value="gcp">GCP</option>
          <option value="azure">Azure</option>
          <option value="snowflake">Snowflake</option>
          <option value="datadog">Datadog</option>
          <option value="open_ai">OpenAI</option>
          <option value="anthropic">Anthropic</option>
          <option value="mongo">MongoDB</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-[#e4e5ea] rounded-xl overflow-hidden">
          <table className="w-full text-[13px]">
            <thead className="bg-gray-50 border-b border-[#e4e5ea] text-xs text-gray-600">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Resource</th>
                <th className="px-4 py-2.5 text-left font-semibold">Provider</th>
                <th className="px-4 py-2.5 text-left font-semibold">Type</th>
                <th className="px-4 py-2.5 text-left font-semibold">Region</th>
                <th className="px-4 py-2.5 text-right font-semibold">6-Mo Spend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {resources.map((r) => (
                <tr
                  key={r.token}
                  onClick={() => setSelected(r)}
                  className={`cursor-pointer transition ${
                    selected?.token === r.token ? "bg-[#f5f3ff]" : "hover:bg-gray-50"
                  }`}
                >
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-gray-900">{r.label}</div>
                    <div className="text-[11px] font-mono-code text-gray-400 truncate max-w-xs">{r.uuid}</div>
                  </td>
                  <td className="px-4 py-2.5">
                    <ProviderBadge provider={r.provider} />
                  </td>
                  <td className="px-4 py-2.5 text-gray-600">{r.type}</td>
                  <td className="px-4 py-2.5 font-mono-code text-xs text-gray-500">{r.region}</td>
                  <td className="px-4 py-2.5 text-right font-mono-code font-semibold text-gray-900">
                    {formatMoney(r.metadata.six_month_cost ?? 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Metadata & Tags Inspector */}
        <div className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-gray-900">Resource Inspector</h3>
          {selected ? (
            <div className="space-y-3 text-xs">
              <div>
                <div className="text-gray-400">Label</div>
                <div className="font-semibold text-gray-900 text-sm">{selected.label}</div>
              </div>
              <div>
                <div className="text-gray-400">Resource UUID / ARN</div>
                <div className="font-mono-code break-all text-gray-700 bg-gray-50 p-2 rounded border border-gray-100 mt-1">
                  {selected.uuid}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="text-gray-400">Account</div>
                  <div className="font-medium text-gray-800">{selected.account_id}</div>
                </div>
                <div>
                  <div className="text-gray-400">Region</div>
                  <div className="font-mono-code text-gray-800">{selected.region}</div>
                </div>
              </div>
              <div>
                <div className="text-gray-400 mb-1">Provider Tags</div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(selected.tags).map(([k, v]) => (
                    <span
                      key={k}
                      className="px-2 py-0.5 rounded bg-[#f5f3ff] text-[#6256ff] font-mono-code text-[11px]"
                    >
                      {k}: {v}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-gray-400 py-8 text-center">
              Click any resource row to inspect ARN, account, metadata, and tags.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
