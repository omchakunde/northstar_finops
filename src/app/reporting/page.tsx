"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  FileText,
  Filter,
  LayoutDashboard,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceContext";
import { formatMoney } from "@/components/NorthstarShell";
import { CostChart } from "@/components/CostChart";

interface CostReportItem {
  token: string;
  title: string;
  filter: string;
  groupings: string;
  date_interval: string;
  is_default: boolean;
  summary?: {
    totalCost: number;
    changePct: number | null;
    timeline: Array<{ bucket: string; series: Record<string, number>; total: number }>;
    seriesNames: string[];
  };
}

interface DashboardItem {
  token: string;
  title: string;
  date_interval: string;
  date_bin: string;
  widgets: Array<{
    token: string;
    widgetable_token?: string;
    widgetable_type?: string;
    title: string;
    content?: { text?: string };
  }>;
}

interface CanvasItem {
  token: string;
  title: string;
  prompt: string;
  status: string;
  updated_at: string;
  data: {
    columns: Array<{ key: string; title: string; type: string }>;
    rows: Array<Record<string, string | number | null>>;
    totals?: Record<string, string | number | null>;
    summary?: string;
  };
}

interface SavedFilterItem {
  token: string;
  title: string;
  filter: string;
}

export default function ReportingPage() {
  const { activeWorkspace } = useWorkspace();
  const [tab, setTab] = useState<"cost-reports" | "dashboards" | "canvases" | "saved-filters">(
    "cost-reports"
  );
  const [reports, setReports] = useState<CostReportItem[]>([]);
  const [dashboards, setDashboards] = useState<DashboardItem[]>([]);
  const [canvases, setCanvases] = useState<CanvasItem[]>([]);
  const [savedFilters, setSavedFilters] = useState<SavedFilterItem[]>([]);

  // New Cost Report modal
  const [newReportOpen, setNewReportOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newFilter, setNewFilter] = useState("");
  const [newGroupings, setNewGroupings] = useState("provider,service");

  // Canvas builder state
  const [canvasTitle, setCanvasTitle] = useState("");
  const [canvasPrompt, setCanvasPrompt] = useState(
    "Show AWS spend for the last 6 months grouped by service. Add share of total spend and sort descending."
  );
  const [previewCanvas, setPreviewCanvas] = useState<CanvasItem["data"] | null>(null);
  const [activeCanvas, setActiveCanvas] = useState<CanvasItem | null>(null);

  // New Dashboard state
  const [newDashTitle, setNewDashTitle] = useState("");
  const [activeDash, setActiveDash] = useState<DashboardItem | null>(null);

  // New Saved Filter state
  const [sfTitle, setSfTitle] = useState("");
  const [sfFilter, setSfFilter] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const t = sp.get("tab");
      if (t === "dashboards" || t === "canvases" || t === "saved-filters") {
        setTab(t);
      }
    }
  }, []);

  const loadAll = async () => {
    const [rRes, dRes, cRes, sfRes] = await Promise.all([
      fetch(`/api/v2/cost_reports?workspace_token=${activeWorkspace}&with_summary=1`).then((r) => r.json()),
      fetch(`/api/v2/dashboards?workspace_token=${activeWorkspace}`).then((r) => r.json()),
      fetch(`/api/v2/canvases?workspace_token=${activeWorkspace}`).then((r) => r.json()),
      fetch(`/api/v2/saved_filters?workspace_token=${activeWorkspace}`).then((r) => r.json()),
    ]);
    setReports(rRes.cost_reports ?? []);
    const dList = dRes.dashboards ?? [];
    setDashboards(dList);
    if (dList.length && !activeDash) setActiveDash(dList[0]);
    const cList = cRes.canvases ?? [];
    setCanvases(cList);
    if (cList.length && !activeCanvas) setActiveCanvas(cList[0]);
    setSavedFilters(sfRes.saved_filters ?? []);
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkspace]);

  const createReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/v2/cost_reports?workspace_token=${activeWorkspace}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTitle,
        filter: newFilter,
        groupings: newGroupings,
      }),
    });
    if (res.ok) {
      setNewReportOpen(false);
      setNewTitle("");
      setNewFilter("");
      await loadAll();
    } else {
      const err = await res.json();
      alert(err.errors?.[0] || "Failed to create report");
    }
  };

  const generateCanvas = async (save: boolean) => {
    const res = await fetch(`/api/v2/canvases?workspace_token=${activeWorkspace}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: canvasTitle || canvasPrompt.slice(0, 48),
        prompt: canvasPrompt,
        preview_only: !save,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (save) {
        setActiveCanvas(data);
        setPreviewCanvas(null);
        await loadAll();
      } else {
        setPreviewCanvas(data.data);
      }
    }
  };

  const createDashboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDashTitle.trim()) return;
    const widgets = reports.slice(0, 3).map((r) => ({
      widgetable_token: r.token,
      title: r.title,
      settings: { display_type: "chart" },
    }));
    const res = await fetch(`/api/v2/dashboards?workspace_token=${activeWorkspace}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newDashTitle.trim(), widgets }),
    });
    if (res.ok) {
      const created = await res.json();
      setNewDashTitle("");
      setActiveDash(created);
      await loadAll();
    }
  };

  const createSavedFilter = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/v2/saved_filters?workspace_token=${activeWorkspace}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: sfTitle, filter: sfFilter }),
    });
    if (res.ok) {
      setSfTitle("");
      setSfFilter("");
      await loadAll();
    } else {
      const err = await res.json();
      alert(err.errors?.[0] || "Invalid VQL");
    }
  };

  const renderCanvasTable = (data: CanvasItem["data"]) => (
    <div className="overflow-x-auto border border-[#e4e5ea] rounded-lg bg-white">
      <table className="w-full text-[13px]">
        <thead className="bg-gray-50 border-b border-[#e4e5ea]">
          <tr>
            {data.columns.map((col) => (
              <th
                key={col.key}
                className={`px-3 py-2.5 text-xs font-semibold text-gray-600 ${
                  col.type === "string" || col.type === "date" ? "text-left" : "text-right"
                }`}
              >
                {col.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {data.rows.map((row, idx) => (
            <tr key={idx} className="hover:bg-gray-50">
              {data.columns.map((col) => {
                const v = row[col.key];
                let formatted = String(v ?? "—");
                if (col.type === "currency" && v !== null && v !== undefined) formatted = formatMoney(Number(v));
                else if (col.type === "percent" && v !== null && v !== undefined) formatted = `${Number(v).toFixed(2)}%`;
                return (
                  <td
                    key={col.key}
                    className={`px-3 py-2 ${
                      col.type === "string" || col.type === "date"
                        ? "text-left font-medium text-gray-900"
                        : "text-right font-mono-code text-gray-700"
                    }`}
                  >
                    {formatted}
                  </td>
                );
              })}
            </tr>
          ))}
          {data.totals && (
            <tr className="bg-[#f5f3ff] font-semibold border-t border-indigo-200">
              {data.columns.map((col) => {
                const v = data.totals?.[col.key];
                let formatted = String(v ?? "");
                if (col.type === "currency" && v !== null && v !== undefined) formatted = formatMoney(Number(v));
                else if (col.type === "percent" && v !== null && v !== undefined) formatted = `${Number(v).toFixed(1)}%`;
                return (
                  <td
                    key={col.key}
                    className={`px-3 py-2.5 ${
                      col.type === "string" ? "text-left text-[#6256ff]" : "text-right font-mono-code text-[#6256ff]"
                    }`}
                  >
                    {formatted}
                  </td>
                );
              })}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Reporting</h1>
          <p className="text-xs text-gray-500">
            Cost Reports, Custom Dashboards, AI Canvas Reports, and VQL Saved Filters
          </p>
        </div>
        <button
          onClick={() => setNewReportOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#7b57ff] hover:bg-[#6256ff] text-white text-xs font-semibold shadow-sm"
        >
          <Plus className="w-4 h-4" /> New Cost Report
        </button>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex items-center gap-6 border-b border-[#e4e5ea] text-[13px] font-medium">
        {[
          { id: "cost-reports", label: `Cost Reports (${reports.length})`, icon: FileText },
          { id: "dashboards", label: `Dashboards (${dashboards.length})`, icon: LayoutDashboard },
          { id: "canvases", label: `Canvas (${canvases.length})`, icon: Sparkles },
          { id: "saved-filters", label: `Saved Filters (${savedFilters.length})`, icon: Filter },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as typeof tab)}
            className={`pb-2.5 inline-flex items-center gap-1.5 border-b-2 transition ${
              tab === t.id
                ? "border-[#7b57ff] text-[#6256ff]"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <t.icon className="w-3.5 h-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      {/* Cost Reports Tab */}
      {tab === "cost-reports" && (
        <div className="bg-white border border-[#e4e5ea] rounded-xl overflow-hidden">
          <table className="w-full text-[13px]">
            <thead className="bg-gray-50 border-b border-[#e4e5ea] text-xs text-gray-600">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Report</th>
                <th className="px-4 py-3 text-left font-semibold">VQL Filter</th>
                <th className="px-4 py-3 text-left font-semibold">Group By</th>
                <th className="px-4 py-3 text-right font-semibold">Accrued Cost</th>
                <th className="px-4 py-3 text-right font-semibold">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {reports.map((r) => (
                <tr key={r.token} className="hover:bg-[#f5f3ff]/50">
                  <td className="px-4 py-3">
                    <Link
                      href={`/reporting/cost-reports/${r.token}`}
                      className="inline-flex items-center gap-2.5 font-semibold text-gray-900 hover:text-[#7b57ff]"
                    >
                      <span className="w-6 h-6 rounded bg-emerald-600 text-white flex items-center justify-center">
                        <FileText className="w-3.5 h-3.5" />
                      </span>
                      <span>{r.title}</span>
                      {r.is_default && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">
                          Default
                        </span>
                      )}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-mono-code text-xs text-gray-600 max-w-md truncate">
                    {r.filter || "(All Providers)"}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600">{r.groupings}</td>
                  <td className="px-4 py-3 text-right font-mono-code font-semibold text-gray-900">
                    {formatMoney(r.summary?.totalCost ?? 0)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-code text-xs">
                    {r.summary?.changePct !== null && r.summary?.changePct !== undefined
                      ? `${r.summary.changePct > 0 ? "+" : ""}${r.summary.changePct.toFixed(2)}%`
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Dashboards Tab */}
      {tab === "dashboards" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {dashboards.map((d) => (
                <button
                  key={d.token}
                  onClick={() => setActiveDash(d)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium border ${
                    activeDash?.token === d.token
                      ? "bg-[#f5f3ff] border-[#7b57ff] text-[#6256ff]"
                      : "bg-white border-[#e4e5ea] text-gray-700"
                  }`}
                >
                  {d.title}
                </button>
              ))}
            </div>
            <form onSubmit={createDashboard} className="flex items-center gap-2">
              <input
                value={newDashTitle}
                onChange={(e) => setNewDashTitle(e.target.value)}
                placeholder="New dashboard title..."
                className="text-xs border border-[#e4e5ea] rounded-md px-3 py-1.5 bg-white"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-md bg-[#7b57ff] text-white text-xs font-medium"
              >
                + Create Dashboard
              </button>
            </form>
          </div>

          {activeDash && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {activeDash.widgets.map((w) => {
                const rpt = reports.find((r) => r.token === w.widgetable_token);
                return (
                  <div
                    key={w.token}
                    className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-gray-900">{w.title}</h3>
                      {rpt && (
                        <Link
                          href={`/reporting/cost-reports/${rpt.token}`}
                          className="text-xs text-[#7b57ff] hover:underline"
                        >
                          Open Report →
                        </Link>
                      )}
                    </div>
                    {w.widgetable_type === "free_text" ? (
                      <p className="text-sm text-gray-600 leading-relaxed">
                        {w.content?.text}
                      </p>
                    ) : rpt?.summary ? (
                      <CostChart
                        timeline={rpt.summary.timeline}
                        seriesNames={rpt.summary.seriesNames}
                        height={220}
                      />
                    ) : (
                      <div className="text-xs text-gray-400 py-8 text-center">
                        Widget linked to {w.widgetable_token}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Canvas Tab */}
      {tab === "canvases" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <Sparkles className="w-4 h-4 text-[#7b57ff]" />
              <span>Canvas Prompt Builder</span>
            </div>
            <input
              value={canvasTitle}
              onChange={(e) => setCanvasTitle(e.target.value)}
              placeholder="Canvas title (e.g. AWS Spend Share)"
              className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-2"
            />
            <textarea
              rows={4}
              value={canvasPrompt}
              onChange={(e) => setCanvasPrompt(e.target.value)}
              className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-2 focus:outline-none focus:border-[#7b57ff]"
              placeholder="Describe the report table, time range, groupings, and sorting..."
            />
            <div className="flex flex-wrap gap-1.5">
              {[
                "Show AWS spend for the last 6 months grouped by service",
                "Show Kubernetes efficiency by namespace",
                "Show costs grouped by business_unit virtual tag",
                "Show AI and OpenAI spend for the last 30 days grouped by service",
              ].map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setCanvasPrompt(ex)}
                  className="text-[11px] px-2 py-1 rounded bg-gray-100 hover:bg-[#f5f3ff] text-gray-600 text-left"
                >
                  {ex}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => generateCanvas(false)}
                className="flex-1 py-2 rounded-md border border-[#7b57ff] text-[#6256ff] text-xs font-semibold hover:bg-[#f5f3ff]"
              >
                Generate Preview
              </button>
              <button
                onClick={() => generateCanvas(true)}
                className="flex-1 py-2 rounded-md bg-[#7b57ff] text-white text-xs font-semibold hover:bg-[#6256ff]"
              >
                Save Canvas
              </button>
            </div>

            <div className="pt-3 border-t border-gray-100 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase text-gray-400">Saved Canvases</div>
              {canvases.map((c) => (
                <button
                  key={c.token}
                  onClick={() => {
                    setActiveCanvas(c);
                    setPreviewCanvas(null);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-md text-xs flex items-center justify-between ${
                    activeCanvas?.token === c.token && !previewCanvas
                      ? "bg-[#f5f3ff] text-[#6256ff] font-medium"
                      : "hover:bg-gray-50 text-gray-700"
                  }`}
                >
                  <span className="truncate">{c.title}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                    {c.status}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2 space-y-3">
            {previewCanvas ? (
              <div className="space-y-3">
                <div className="text-xs font-medium text-[#6256ff] bg-[#f5f3ff] px-3 py-2 rounded-lg">
                  Preview: {previewCanvas.summary}
                </div>
                {renderCanvasTable(previewCanvas)}
              </div>
            ) : activeCanvas ? (
              <div className="space-y-3">
                <div className="bg-white border border-[#e4e5ea] rounded-xl p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-gray-900">{activeCanvas.title}</h3>
                    <span className="text-xs text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                      {activeCanvas.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">{activeCanvas.prompt}</p>
                </div>
                {renderCanvasTable(activeCanvas.data)}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Saved Filters Tab */}
      {tab === "saved-filters" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form onSubmit={createSavedFilter} className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-gray-900">Create Saved Filter (VQL)</h3>
            <input
              required
              value={sfTitle}
              onChange={(e) => setSfTitle(e.target.value)}
              placeholder="Filter title (e.g. Production RDS)"
              className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-2"
            />
            <textarea
              required
              rows={4}
              value={sfFilter}
              onChange={(e) => setSfFilter(e.target.value)}
              placeholder="costs.provider = 'aws' AND tags.name = 'environment' AND tags.value = 'production'"
              className="w-full text-xs font-mono-code border border-[#e4e5ea] rounded-md px-3 py-2"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-md bg-[#7b57ff] text-white text-xs font-semibold hover:bg-[#6256ff]"
            >
              Save VQL Filter
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-[#e4e5ea] rounded-xl overflow-hidden">
            <table className="w-full text-[13px]">
              <thead className="bg-gray-50 border-b border-[#e4e5ea] text-xs text-gray-600">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">Title</th>
                  <th className="px-4 py-2.5 text-left font-semibold">VQL Expression</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {savedFilters.map((sf) => (
                  <tr key={sf.token}>
                    <td className="px-4 py-3 font-medium text-gray-900">{sf.title}</td>
                    <td className="px-4 py-3 font-mono-code text-xs text-gray-600">{sf.filter}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={async () => {
                          await fetch(`/api/v2/saved_filters?token=${sf.token}`, { method: "DELETE" });
                          await loadAll();
                        }}
                        className="text-gray-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Cost Report Modal */}
      {newReportOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4"
          onClick={() => setNewReportOpen(false)}
        >
          <form
            onSubmit={createReport}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-xl border border-[#e4e5ea] shadow-xl p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-gray-900">New Cost Report</h2>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Report Title</label>
              <input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Production Compute & Databases"
                className="w-full text-sm border border-[#e4e5ea] rounded-md px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">VQL Filter (optional)</label>
              <textarea
                rows={3}
                value={newFilter}
                onChange={(e) => setNewFilter(e.target.value)}
                placeholder="costs.provider = 'aws' AND tags.name = 'environment' AND tags.value = 'production'"
                className="w-full text-xs font-mono-code border border-[#e4e5ea] rounded-md px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Group By (comma-separated)</label>
              <input
                value={newGroupings}
                onChange={(e) => setNewGroupings(e.target.value)}
                className="w-full text-xs font-mono-code border border-[#e4e5ea] rounded-md px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewReportOpen(false)}
                className="px-4 py-2 rounded-md border border-[#e4e5ea] text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-[#7b57ff] text-white text-xs font-semibold"
              >
                Create Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
