"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  AreaChart,
  BarChart3,
  BarChart2,
  Calendar,
  ChevronDown,
  ChevronRight,
  Code2,
  Download,
  FileText,
  Filter,
  Layers,
  LineChart,
  Pencil,
  PieChart,
  Plus,
  Settings,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { ChartMode, CostChart } from "@/components/CostChart";
import { formatMoney, ProviderBadge } from "@/components/NorthstarShell";

interface ReportPayload {
  token: string;
  workspace_token: string;
  title: string;
  filter: string;
  groupings: string;
  chart_type: string;
  date_bin: string;
  date_interval: string;
  is_default: boolean;
  settings: Record<string, boolean>;
  query: {
    window: { startDate: string; endDate: string; prevStartDate: string; prevEndDate: string };
    totalCost: number;
    previousTotalCost: number;
    changePct: number | null;
    buckets: string[];
    seriesNames: string[];
    timeline: Array<{ bucket: string; series: Record<string, number>; total: number }>;
    breakdown: Array<{
      key: string;
      dimensions: Record<string, string>;
      accruedCost: number;
      previousCost: number;
      changePct: number | null;
      sharePct: number;
      byBucket: Record<string, number>;
    }>;
  };
  forecasts: Array<{ date: string; amount: number; lower_bound: number; upper_bound: number }>;
  anomalies: Array<{
    token: string;
    alerted_at: string;
    category: string;
    provider: string;
    service: string;
    amount: number;
    seven_day_average: number;
    status: string;
  }>;
}

const GROUP_OPTIONS = [
  { id: "account_id", label: "Account" },
  { id: "billing_account_id", label: "Billing Account" },
  { id: "region", label: "Region" },
  { id: "service", label: "Service" },
  { id: "resource_id", label: "Resource" },
  { id: "provider", label: "Provider" },
  { id: "category", label: "Category" },
  { id: "subcategory", label: "Subcategory" },
  { id: "charge_type", label: "Charge Type" },
  { id: "tagged", label: "Tagged" },
  { id: "usage_unit", label: "Usage Unit" },
];

export default function CostReportDetailPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();

  const [report, setReport] = useState<ReportPayload | null>(null);
  const [subTab, setSubTab] = useState<"overview" | "anomalies" | "forecasts">("overview");
  const [chartMode, setChartMode] = useState<ChartMode>("stacked-bar");
  const [displayUnit, setDisplayUnit] = useState<"$" | "%">("$");
  const [tableMode, setTableMode] = useState<"cumulative" | "by_date">("cumulative");

  // Editable controls
  const [title, setTitle] = useState("");
  const [editingTitle, setEditingTitle] = useState(false);
  const [filterText, setFilterText] = useState("");
  const [vqlError, setVqlError] = useState<string | null>(null);
  const [groupings, setGroupings] = useState<string[]>(["provider", "service"]);
  const [dateInterval, setDateInterval] = useState("last_3_months");
  const [dateBin, setDateBin] = useState("month");

  // Popovers
  const [filterOpen, setFilterOpen] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [availableTags, setAvailableTags] = useState<Array<{ key: string; is_virtual: boolean }>>([]);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  // Visual filter builder helpers
  const [builderField, setBuilderField] = useState("costs.provider");
  const [builderOp, setBuilderOp] = useState("=");
  const [builderVal, setBuilderVal] = useState("aws");

  const fetchReport = async (overrides?: {
    filter?: string;
    groupings?: string[];
    dateInterval?: string;
    dateBin?: string;
  }) => {
    const f = overrides?.filter !== undefined ? overrides.filter : filterText;
    const g = overrides?.groupings ?? groupings;
    const di = overrides?.dateInterval ?? dateInterval;
    const db = overrides?.dateBin ?? dateBin;

    const params = new URLSearchParams();
    if (overrides) {
      params.set("filter", f);
      params.set("groupings", g.join(","));
      params.set("date_interval", di);
      params.set("date_bin", db);
    }
    const qs = params.toString() ? `?${params.toString()}` : "";
    const res = await fetch(`/api/v2/cost_reports/${token}${qs}`);
    if (!res.ok) {
      const err = await res.json();
      setVqlError(err.errors?.[0] || "Failed to evaluate query");
      return;
    }
    setVqlError(null);
    const data = (await res.json()) as ReportPayload;
    setReport(data);
    if (!overrides) {
      setTitle(data.title);
      setFilterText(data.filter);
      setGroupings(data.groupings ? data.groupings.split(",").filter(Boolean) : []);
      setDateInterval(data.date_interval);
      setDateBin(data.date_bin);
      if (data.chart_type === "area") setChartMode("area");
      else if (data.chart_type === "line") setChartMode("line");
    }
  };

  useEffect(() => {
    void fetchReport();
    fetch("/api/v2/tags")
      .then((r) => r.json())
      .then((d: { tags?: Array<{ key: string; is_virtual: boolean }> }) =>
        setAvailableTags(d.tags ?? [])
      )
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const toggleGrouping = (dim: string) => {
    const next = groupings.includes(dim)
      ? groupings.filter((g) => g !== dim)
      : [...groupings, dim];
    setGroupings(next);
    void fetchReport({ groupings: next });
  };

  const applyVql = () => {
    void fetchReport({ filter: filterText });
  };

  const appendBuilderCondition = () => {
    const expr =
      builderOp === "IN"
        ? `${builderField} IN (${builderVal
            .split(",")
            .map((v) => `'${v.trim()}'`)
            .join(", ")})`
        : `${builderField} ${builderOp} '${builderVal.trim()}'`;
    const next = filterText.trim() ? `(${filterText.trim()}) AND ${expr}` : expr;
    setFilterText(next);
    void fetchReport({ filter: next });
  };

  const saveReport = async () => {
    setSaving(true);
    const res = await fetch(`/api/v2/cost_reports/${token}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        filter: filterText,
        groupings: groupings.join(","),
        date_interval: dateInterval,
        date_bin: dateBin,
        chart_type: chartMode === "area" ? "area" : chartMode === "line" ? "line" : "bar",
      }),
    });
    setSaving(false);
    if (res.ok) {
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 1800);
    } else {
      const err = await res.json();
      setVqlError(err.errors?.[0] || "Save failed");
    }
  };

  const deleteReport = async () => {
    if (!report || report.is_default) return;
    const res = await fetch(`/api/v2/cost_reports/${token}`, { method: "DELETE" });
    if (res.ok) router.push("/reporting");
  };

  if (!report) {
    return (
      <div className="max-w-[1440px] mx-auto px-6 py-12 text-sm text-gray-500">
        Loading Cost Report...
      </div>
    );
  }

  const openAnomalies = report.anomalies.filter((a) => a.status === "open");
  const activeDims = groupings.length > 0 ? groupings : ["all"];

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-5 space-y-4">
      {/* Report Header matching ui-cost-report.png */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#0d8b6b] text-white flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-gray-500">Cost Reports</div>
            <div className="flex items-center gap-2">
              {editingTitle ? (
                <input
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  onBlur={() => setEditingTitle(false)}
                  onKeyDown={(e) => e.key === "Enter" && setEditingTitle(false)}
                  className="text-lg font-bold text-gray-900 border-b border-[#7b57ff] focus:outline-none"
                />
              ) : (
                <h1 className="text-lg font-bold text-gray-900">{title}</h1>
              )}
              <button
                onClick={() => setEditingTitle(true)}
                className="text-gray-400 hover:text-gray-700"
                title="Rename report"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-400 hidden sm:inline">Live warehouse</span>
          {!report.is_default && (
            <button
              onClick={deleteReport}
              title="Delete Report"
              className="p-2 rounded-md border border-[#e4e5ea] bg-white hover:bg-rose-50 text-gray-500 hover:text-rose-600"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <a
            href={`/api/v2/costs?cost_report_token=${token}&format=csv`}
            title="Export CSV"
            className="p-2 rounded-md border border-[#e4e5ea] bg-white hover:bg-gray-50 text-gray-600"
          >
            <Download className="w-4 h-4" />
          </a>
          <button
            onClick={saveReport}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#7b57ff] hover:bg-[#6256ff] text-white text-xs font-semibold shadow-sm"
          >
            {savedToast ? "Saved!" : saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>

      {/* Sub-tabs: Overview | Anomalies | Forecasts */}
      <div className="flex items-center gap-6 border-b border-[#e4e5ea] text-[13px] font-medium">
        <button
          onClick={() => setSubTab("overview")}
          className={`pb-2.5 border-b-2 transition ${
            subTab === "overview" ? "border-[#7b57ff] text-gray-900" : "border-transparent text-gray-500"
          }`}
        >
          Overview
        </button>
        <button
          onClick={() => setSubTab("anomalies")}
          className={`pb-2.5 border-b-2 inline-flex items-center gap-1.5 transition ${
            subTab === "anomalies" ? "border-[#7b57ff] text-gray-900" : "border-transparent text-gray-500"
          }`}
        >
          <span>Anomalies</span>
          {openAnomalies.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[11px] font-bold">
              {openAnomalies.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setSubTab("forecasts")}
          className={`pb-2.5 border-b-2 transition ${
            subTab === "forecasts" ? "border-[#7b57ff] text-gray-900" : "border-transparent text-gray-500"
          }`}
        >
          Forecasts
        </button>
      </div>

      {/* Controls Bar matching ui-cost-report.png & ui-grouping.png */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 relative">
          {/* Filters + VQL Editor Button */}
          <div className="relative">
            <button
              onClick={() => {
                setFilterOpen((v) => !v);
                setGroupOpen(false);
                setSettingsOpen(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium ${
                filterText
                  ? "bg-[#f5f3ff] border-[#7b57ff] text-[#6256ff]"
                  : "bg-white border-[#e4e5ea] text-gray-700 hover:bg-gray-50"
              }`}
            >
              <Filter className="w-3.5 h-3.5" /> Filters
              {filterText && <span className="px-1 bg-[#7b57ff] text-white rounded text-[10px]">VQL</span>}
            </button>

            {filterOpen && (
              <div className="absolute left-0 top-10 w-[440px] max-w-[92vw] bg-white border border-[#e4e5ea] rounded-xl shadow-2xl p-4 z-30 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-900 flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5 text-[#7b57ff]" /> VQL Filter Editor
                  </span>
                  <button
                    onClick={() => {
                      setFilterText("");
                      void fetchReport({ filter: "" });
                    }}
                    className="text-[11px] text-gray-400 hover:text-gray-700"
                  >
                    Clear All
                  </button>
                </div>

                {/* Visual Filter Builder row */}
                <div className="flex items-center gap-1.5 bg-gray-50 p-2 rounded-md border border-gray-200">
                  <select
                    value={builderField}
                    onChange={(e) => setBuilderField(e.target.value)}
                    className="text-xs border border-gray-200 rounded px-1.5 py-1 bg-white"
                  >
                    <option value="costs.provider">costs.provider</option>
                    <option value="costs.service">costs.service</option>
                    <option value="costs.region">costs.region</option>
                    <option value="costs.account_id">costs.account_id</option>
                    <option value="costs.category">costs.category</option>
                    <option value="costs.charge_type">costs.charge_type</option>
                    <option value="tags.name">tags.name</option>
                    <option value="tags.value">tags.value</option>
                  </select>
                  <select
                    value={builderOp}
                    onChange={(e) => setBuilderOp(e.target.value)}
                    className="text-xs border border-gray-200 rounded px-1.5 py-1 bg-white"
                  >
                    <option value="=">=</option>
                    <option value="!=">!=</option>
                    <option value="IN">IN</option>
                    <option value="LIKE">LIKE</option>
                    <option value="~*">~*</option>
                  </select>
                  <input
                    value={builderVal}
                    onChange={(e) => setBuilderVal(e.target.value)}
                    className="flex-1 min-w-0 text-xs border border-gray-200 rounded px-2 py-1 bg-white"
                  />
                  <button
                    type="button"
                    onClick={appendBuilderCondition}
                    className="px-2 py-1 rounded bg-[#7b57ff] text-white text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <textarea
                  rows={3}
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="e.g. costs.provider = 'aws' AND tags.name = 'environment' AND tags.value = 'production'"
                  className="w-full text-xs font-mono-code border border-[#e4e5ea] rounded-md p-2.5 focus:outline-none focus:border-[#7b57ff]"
                />
                {vqlError && <div className="text-xs text-rose-600">{vqlError}</div>}

                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setFilterOpen(false)}
                    className="px-3 py-1.5 rounded border border-[#e4e5ea] text-xs"
                  >
                    Close
                  </button>
                  <button
                    onClick={applyVql}
                    className="px-3 py-1.5 rounded bg-[#7b57ff] text-white text-xs font-semibold"
                  >
                    Apply VQL
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Group By Popover matching ui-grouping.png */}
          <div className="relative">
            <button
              onClick={() => {
                setGroupOpen((v) => !v);
                setFilterOpen(false);
                setSettingsOpen(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#7b57ff] bg-[#f5f3ff] text-[#6256ff] text-xs font-medium"
            >
              <Layers className="w-3.5 h-3.5" /> Group By{" "}
              <span className="pl-1 border-l border-indigo-200 font-semibold">
                {groupings.length}
              </span>
            </button>

            {groupOpen && (
              <div className="absolute left-0 top-10 w-60 bg-white border border-[#e4e5ea] rounded-xl shadow-2xl p-1.5 z-30">
                <button
                  onClick={() => {
                    setGroupings([]);
                    void fetchReport({ groupings: [] });
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-md text-xs hover:bg-gray-50 flex items-center gap-2 text-gray-700"
                >
                  <input type="checkbox" checked={groupings.length === 0} readOnly className="accent-[#7b57ff]" />
                  <span>Ungrouped</span>
                </button>
                <div className="px-2.5 py-1 text-[11px] font-semibold text-gray-400">Group By...</div>
                {GROUP_OPTIONS.map((opt) => {
                  const active = groupings.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      onClick={() => toggleGrouping(opt.id)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs flex items-center gap-2 ${
                        active ? "bg-[#f5f3ff] text-[#6256ff] font-medium" : "hover:bg-gray-50 text-gray-700"
                      }`}
                    >
                      <input type="checkbox" checked={active} readOnly className="accent-[#7b57ff]" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
                <div className="my-1 border-t border-gray-100" />
                <div className="px-2.5 py-1 text-[11px] font-semibold text-gray-400 flex items-center justify-between">
                  <span>Tags & Virtual Tags</span>
                  <ChevronRight className="w-3 h-3" />
                </div>
                <div className="max-h-36 overflow-y-auto">
                  {availableTags.map((t) => {
                    const dim = `tag:${t.key}`;
                    const active = groupings.includes(dim);
                    return (
                      <button
                        key={t.key}
                        onClick={() => toggleGrouping(dim)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs flex items-center justify-between ${
                          active ? "bg-[#f5f3ff] text-[#6256ff] font-medium" : "hover:bg-gray-50 text-gray-700"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input type="checkbox" checked={active} readOnly className="accent-[#7b57ff]" />
                          <span>{t.key}</span>
                        </span>
                        {t.is_virtual && (
                          <span className="text-[10px] px-1 rounded bg-purple-100 text-purple-700">
                            Virtual
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={() => setSettingsOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#e4e5ea] bg-white hover:bg-gray-50 text-xs font-medium text-gray-700"
          >
            <Settings className="w-3.5 h-3.5" /> Cost Settings
          </button>

          {settingsOpen && (
            <div className="absolute left-40 top-10 w-60 bg-white border border-[#e4e5ea] rounded-xl shadow-xl p-3 z-30 text-xs space-y-2">
              <div className="font-semibold text-gray-900">Cost Settings</div>
              <div className="text-gray-500">Credits, refunds, EDP discounts, and amortization enabled.</div>
              <div className="text-[11px] font-mono-code text-gray-400">
                Prev: {report.query.window.prevStartDate} → {report.query.window.prevEndDate}
              </div>
            </div>
          )}

          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#e4e5ea] bg-white text-xs text-gray-600">
            <SlidersHorizontal className="w-3.5 h-3.5" /> {report.query.breakdown.length} groups
          </span>
        </div>

        {/* Date Interval & Date Bin */}
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#e4e5ea] bg-white text-xs">
            <Calendar className="w-3.5 h-3.5 text-[#7b57ff]" />
            <select
              value={dateInterval}
              onChange={(e) => {
                setDateInterval(e.target.value);
                void fetchReport({ dateInterval: e.target.value });
              }}
              className="font-medium text-[#6256ff] bg-transparent focus:outline-none"
            >
              <option value="this_month">This Month</option>
              <option value="last_7_days">Last 7 Days</option>
              <option value="last_14_days">Last 14 Days</option>
              <option value="last_30_days">Last 30 Days</option>
              <option value="last_month">Last Month</option>
              <option value="last_3_months">Last 3 Months</option>
              <option value="last_6_months">Last 6 Months</option>
              <option value="year_to_date">Year to Date</option>
            </select>
            <span className="text-gray-400 border-l border-gray-200 pl-2 hidden sm:inline">
              {report.query.window.startDate} – {report.query.window.endDate}
            </span>
          </div>

          <div className="inline-flex items-center px-2.5 py-1.5 rounded-md border border-[#e4e5ea] bg-white text-xs">
            <select
              value={dateBin}
              onChange={(e) => {
                setDateBin(e.target.value);
                void fetchReport({ dateBin: e.target.value });
              }}
              className="font-medium text-gray-700 bg-transparent focus:outline-none"
            >
              <option value="day">Daily</option>
              <option value="week">Weekly</option>
              <option value="month">Monthly</option>
              <option value="cumulative">Cumulative</option>
            </select>
            <ChevronDown className="w-3 h-3 text-gray-400 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Main Overview Tab */}
      {subTab === "overview" && (
        <div className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          {/* KPI + Chart Type Switcher */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-baseline gap-2.5">
                <span className="text-2xl font-bold text-gray-900 font-mono-code">
                  {formatMoney(report.query.totalCost)}
                </span>
                {report.query.changePct !== null && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-gray-100 text-gray-800 font-mono-code">
                    {report.query.changePct > 0 ? `+${report.query.changePct.toFixed(2)}%` : `${report.query.changePct.toFixed(2)}%`}
                  </span>
                )}
              </div>
              <div className="text-xs text-gray-500 mt-0.5">Accrued Costs</div>
            </div>

            {/* 5-Mode Chart Switcher matching ui-visualizations.png */}
            <div className="inline-flex items-center p-1 rounded-full border border-[#e4e5ea] bg-white">
              {[
                { id: "stacked-bar", icon: BarChart3, title: "Stacked Bar" },
                { id: "grouped-bar", icon: BarChart2, title: "Grouped Bar" },
                { id: "line", icon: LineChart, title: "Line" },
                { id: "area", icon: AreaChart, title: "Stacked Area" },
                { id: "pie", icon: PieChart, title: "Pie / Donut" },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => setChartMode(m.id as ChartMode)}
                  title={m.title}
                  className={`p-2 rounded-full transition ${
                    chartMode === m.id ? "bg-[#f5f3ff] text-[#7b57ff]" : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  <m.icon className="w-4 h-4" />
                </button>
              ))}
            </div>
          </div>

          <CostChart
            timeline={report.query.timeline}
            seriesNames={report.query.seriesNames}
            mode={chartMode}
            displayUnit={displayUnit}
          />

          {/* % | $ and Cumulative | By Date Toggles */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
            <div className="inline-flex rounded-md border border-[#e4e5ea] overflow-hidden text-xs">
              <button
                onClick={() => setDisplayUnit("%")}
                className={`px-2.5 py-1 font-medium ${displayUnit === "%" ? "bg-[#f5f3ff] text-[#6256ff]" : "bg-white text-gray-600"}`}
              >
                %
              </button>
              <button
                onClick={() => setDisplayUnit("$")}
                className={`px-2.5 py-1 font-medium border-l border-[#e4e5ea] ${displayUnit === "$" ? "bg-[#f5f3ff] text-[#6256ff]" : "bg-white text-gray-600"}`}
              >
                $
              </button>
            </div>
            <div className="inline-flex rounded-md border border-[#e4e5ea] overflow-hidden text-xs">
              <button
                onClick={() => setTableMode("cumulative")}
                className={`px-3 py-1 font-medium ${tableMode === "cumulative" ? "bg-[#f5f3ff] text-[#6256ff]" : "bg-white text-gray-600"}`}
              >
                Cumulative
              </button>
              <button
                onClick={() => setTableMode("by_date")}
                className={`px-3 py-1 font-medium border-l border-[#e4e5ea] ${tableMode === "by_date" ? "bg-[#f5f3ff] text-[#6256ff]" : "bg-white text-gray-600"}`}
              >
                By Date
              </button>
            </div>
          </div>

          {/* Breakdown Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-gray-200 text-xs text-gray-600">
                  {activeDims.map((d) => (
                    <th key={d} className="py-2.5 px-3 text-left font-semibold capitalize">
                      {d.replace("tag:", "Tag: ").replace(/_/g, " ")}
                    </th>
                  ))}
                  {tableMode === "cumulative" ? (
                    <>
                      <th className="py-2.5 px-3 text-right font-semibold text-[#7b57ff]">
                        Accrued Costs ↓
                      </th>
                      <th className="py-2.5 px-3 text-right font-semibold">Previous Period</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Change</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Share</th>
                    </>
                  ) : (
                    report.query.buckets.map((b) => (
                      <th key={b} className="py-2.5 px-3 text-right font-semibold font-mono-code">
                        {b}
                      </th>
                    ))
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {report.query.breakdown.map((row) => (
                  <tr key={row.key} className="hover:bg-gray-50">
                    {activeDims.map((d) => (
                      <td key={d} className="py-2.5 px-3 text-gray-900">
                        {d === "provider" ? (
                          <ProviderBadge provider={row.dimensions[d] || ""} />
                        ) : (
                          <span className="font-medium">{row.dimensions[d] ?? "—"}</span>
                        )}
                      </td>
                    ))}
                    {tableMode === "cumulative" ? (
                      <>
                        <td className="py-2.5 px-3 text-right font-mono-code font-semibold text-gray-900">
                          {displayUnit === "%" ? `${row.sharePct.toFixed(2)}%` : formatMoney(row.accruedCost)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-code text-gray-600">
                          {formatMoney(row.previousCost)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-code text-xs">
                          {row.changePct !== null
                            ? `${row.changePct > 0 ? "+" : ""}${row.changePct.toFixed(2)}%`
                            : "—"}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-code text-xs text-gray-500">
                          {row.sharePct.toFixed(1)}%
                        </td>
                      </>
                    ) : (
                      report.query.buckets.map((b) => (
                        <td key={b} className="py-2.5 px-3 text-right font-mono-code text-gray-700">
                          {formatMoney(row.byBucket[b] ?? 0)}
                        </td>
                      ))
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Anomalies Sub-Tab */}
      {subTab === "anomalies" && (
        <div className="bg-white border border-[#e4e5ea] rounded-xl overflow-hidden">
          <table className="w-full text-[13px]">
            <thead className="bg-gray-50 border-b border-[#e4e5ea] text-xs text-gray-600">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Date</th>
                <th className="px-4 py-3 text-left font-semibold">Provider</th>
                <th className="px-4 py-3 text-left font-semibold">Service</th>
                <th className="px-4 py-3 text-right font-semibold">Observed</th>
                <th className="px-4 py-3 text-right font-semibold">7-Day Avg</th>
                <th className="px-4 py-3 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {report.anomalies.map((a) => (
                <tr key={a.token}>
                  <td className="px-4 py-3 text-gray-600">{a.alerted_at.slice(0, 10)}</td>
                  <td className="px-4 py-3">
                    <ProviderBadge provider={a.provider} />
                  </td>
                  <td className="px-4 py-3 font-medium text-gray-900">{a.service}</td>
                  <td className="px-4 py-3 text-right font-mono-code font-semibold text-rose-600">
                    {formatMoney(a.amount)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-code text-gray-600">
                    {formatMoney(a.seven_day_average)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-medium ${
                        a.status === "open"
                          ? "bg-rose-50 text-rose-700"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {a.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Forecasts Sub-Tab */}
      {subTab === "forecasts" && (
        <div className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-gray-900">
              6-Month Cost Forecast (Linear Trend + Confidence Interval)
            </h2>
            <p className="text-xs text-gray-500">
              Projected from historical {dateBin} spend in this Cost Report.
            </p>
          </div>
          <CostChart
            timeline={report.query.timeline}
            seriesNames={report.query.seriesNames}
            mode="stacked-bar"
            forecast={report.forecasts}
          />
          <table className="w-full text-[13px] border-t border-gray-100">
            <thead>
              <tr className="border-b border-gray-200 text-xs text-gray-600">
                <th className="py-2 text-left font-semibold">Projected Period</th>
                <th className="py-2 text-right font-semibold">Forecasted Spend</th>
                <th className="py-2 text-right font-semibold">Lower Bound</th>
                <th className="py-2 text-right font-semibold">Upper Bound</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {report.forecasts.map((f) => (
                <tr key={f.date}>
                  <td className="py-2 font-medium text-gray-900">{f.date}</td>
                  <td className="py-2 text-right font-mono-code font-semibold text-[#6256ff]">
                    {formatMoney(f.amount)}
                  </td>
                  <td className="py-2 text-right font-mono-code text-gray-500">
                    {formatMoney(f.lower_bound)}
                  </td>
                  <td className="py-2 text-right font-mono-code text-gray-500">
                    {formatMoney(f.upper_bound)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
