"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, BellRing, Network, Plus, Trash2 } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceContext";
import { formatMoney, ProviderBadge } from "@/components/NorthstarShell";

interface AnomalyItem {
  token: string;
  alerted_at: string;
  category: string;
  provider: string;
  service: string;
  amount: string;
  previous_amount: string;
  seven_day_average: string;
  status: string;
  feedback: string;
  resources: string[];
}

interface CostAlertItem {
  token: string;
  title: string;
  interval: string;
  threshold: number;
  unit_type: string;
  email_recipients: string[];
  slack_channels: string[];
}

interface NetworkRow {
  traffic_category: string;
  region: string;
  peer_region: string;
  source_resource: string;
  destination_resource: string;
  gb_transferred: number;
  cost_amount: number;
}

export default function IssuesPage() {
  const { activeWorkspace } = useWorkspace();
  const [tab, setTab] = useState<"anomalies" | "cost-alerts" | "network">("anomalies");
  const [anomalies, setAnomalies] = useState<AnomalyItem[]>([]);
  const [alerts, setAlerts] = useState<CostAlertItem[]>([]);
  const [events, setEvents] = useState<Array<{ token: string; current_cost: number; previous_cost: number; change_percentage: number; triggered_at: string }>>([]);
  const [networkRows, setNetworkRows] = useState<NetworkRow[]>([]);

  const [alertTitle, setAlertTitle] = useState("");
  const [alertThreshold, setAlertThreshold] = useState("15");
  const [alertSlack, setAlertSlack] = useState("#cloud-finops");

  const loadAll = async () => {
    const [aRes, caRes, nRes] = await Promise.all([
      fetch(`/api/v2/anomaly_alerts?workspace_token=${activeWorkspace}`).then((r) => r.json()),
      fetch(`/api/v2/cost_alerts?workspace_token=${activeWorkspace}`).then((r) => r.json()),
      fetch(`/api/v2/network_flow_reports?workspace_token=${activeWorkspace}`).then((r) => r.json()),
    ]);
    setAnomalies(aRes.anomaly_alerts ?? []);
    setAlerts(caRes.cost_alerts ?? []);
    setEvents(caRes.events ?? []);
    setNetworkRows(nRes.breakdown ?? []);
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkspace]);

  const updateAnomaly = async (token: string, status: string, feedback = "") => {
    await fetch(`/api/v2/anomaly_alerts?workspace_token=${activeWorkspace}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, status, feedback }),
    });
    await loadAll();
  };

  const createAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertTitle.trim()) return;
    await fetch(`/api/v2/cost_alerts?workspace_token=${activeWorkspace}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: alertTitle.trim(),
        threshold: Number(alertThreshold),
        slack_channels: [alertSlack],
      }),
    });
    setAlertTitle("");
    await loadAll();
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-5">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Issues, Cost Alerts & Network Flow</h1>
        <p className="text-xs text-gray-500">
          Automated 7-day baseline anomaly detection, Slack/Email Cost Alerts, and VPC/Egress Network Flow analysis
        </p>
      </div>

      <div className="flex items-center gap-6 border-b border-[#e4e5ea] text-[13px] font-medium">
        {[
          { id: "anomalies", label: `Anomaly Alerts (${anomalies.filter((a) => a.status === "open").length} open)`, icon: AlertTriangle },
          { id: "cost-alerts", label: `Cost Alerts (${alerts.length})`, icon: BellRing },
          { id: "network", label: "Network Flow Reports", icon: Network },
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

      {tab === "anomalies" && (
        <div className="space-y-3">
          {anomalies.map((a) => (
            <div
              key={a.token}
              className="bg-white border border-[#e4e5ea] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <ProviderBadge provider={a.provider} />
                  <span className="font-semibold text-sm text-gray-900">{a.service}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                      a.status === "open"
                        ? "bg-rose-50 text-rose-700"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {a.status}
                  </span>
                </div>
                <div className="text-xs text-gray-500">
                  {a.alerted_at.slice(0, 10)} • {a.category} • Resources: {a.resources.join(", ") || "—"}
                </div>
                {a.feedback && (
                  <div className="text-xs text-gray-600 italic">Note: {a.feedback}</div>
                )}
              </div>

              <div className="flex items-center gap-5 shrink-0">
                <div className="text-right">
                  <div className="text-base font-bold text-rose-600 font-mono-code">
                    {formatMoney(a.amount)}
                  </div>
                  <div className="text-[11px] text-gray-400 font-mono-code">
                    7d avg: {formatMoney(a.seven_day_average)}
                  </div>
                </div>
                {a.status === "open" ? (
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => updateAnomaly(a.token, "resolved", "Investigated and remediated")}
                      className="px-3 py-1.5 rounded-md bg-[#7b57ff] text-white text-xs font-semibold"
                    >
                      Resolve
                    </button>
                    <button
                      onClick={() => updateAnomaly(a.token, "archived", "Expected traffic surge")}
                      className="px-3 py-1.5 rounded-md border border-[#e4e5ea] bg-white text-xs font-medium text-gray-600"
                    >
                      Archive
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => updateAnomaly(a.token, "open", "")}
                    className="px-3 py-1.5 rounded-md border border-[#e4e5ea] bg-white text-xs text-gray-600"
                  >
                    Reopen
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "cost-alerts" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white border border-[#e4e5ea] rounded-xl overflow-hidden">
              <table className="w-full text-[13px]">
                <thead className="bg-gray-50 border-b border-[#e4e5ea] text-xs text-gray-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">Alert Rule</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Interval</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Threshold</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Channels</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {alerts.map((al) => (
                    <tr key={al.token}>
                      <td className="px-4 py-3 font-semibold text-gray-900">{al.title}</td>
                      <td className="px-4 py-3 text-gray-600">{al.interval}</td>
                      <td className="px-4 py-3 text-right font-mono-code font-semibold text-[#6256ff]">
                        +{al.threshold}%
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-500">
                        {[...al.slack_channels, ...al.email_recipients].join(", ")}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={async () => {
                            await fetch(`/api/v2/cost_alerts?token=${al.token}`, { method: "DELETE" });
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

            <div className="bg-white border border-[#e4e5ea] rounded-xl p-4">
              <h3 className="text-xs font-semibold uppercase text-gray-400 mb-2">Recent Alert Events</h3>
              {events.map((ev) => (
                <div key={ev.token} className="flex items-center justify-between text-xs py-1.5 border-b border-gray-50">
                  <span className="text-gray-700">{ev.triggered_at}</span>
                  <span className="font-mono-code text-rose-600 font-semibold">
                    {formatMoney(ev.previous_cost)} → {formatMoney(ev.current_cost)} (+{ev.change_percentage}%)
                  </span>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={createAlert} className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-gray-900">Create Cost Alert</h3>
            <input
              required
              value={alertTitle}
              onChange={(e) => setAlertTitle(e.target.value)}
              placeholder="Alert title"
              className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-2"
            />
            <input
              type="number"
              value={alertThreshold}
              onChange={(e) => setAlertThreshold(e.target.value)}
              placeholder="Threshold %"
              className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-2"
            />
            <input
              value={alertSlack}
              onChange={(e) => setAlertSlack(e.target.value)}
              placeholder="Slack channel"
              className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-2"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-md bg-[#7b57ff] text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Create Alert
            </button>
          </form>
        </div>
      )}

      {tab === "network" && (
        <div className="bg-white border border-[#e4e5ea] rounded-xl overflow-hidden">
          <table className="w-full text-[13px]">
            <thead className="bg-gray-50 border-b border-[#e4e5ea] text-xs text-gray-600">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Traffic Category</th>
                <th className="px-4 py-2.5 text-left font-semibold">Source → Destination</th>
                <th className="px-4 py-2.5 text-left font-semibold">Region Path</th>
                <th className="px-4 py-2.5 text-right font-semibold">Volume (GB)</th>
                <th className="px-4 py-2.5 text-right font-semibold">30-Day Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {networkRows.map((n, idx) => (
                <tr key={idx} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-semibold text-gray-900">{n.traffic_category}</td>
                  <td className="px-4 py-3 font-mono-code text-xs text-gray-700">
                    {n.source_resource} → {n.destination_resource}
                  </td>
                  <td className="px-4 py-3 font-mono-code text-xs text-gray-500">
                    {n.region} → {n.peer_region}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-code">{n.gb_transferred.toLocaleString()} GB</td>
                  <td className="px-4 py-3 text-right font-mono-code font-bold text-gray-900">
                    {formatMoney(n.cost_amount)}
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
