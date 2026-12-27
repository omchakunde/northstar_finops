"use client";

import React, { useEffect, useState } from "react";
import {
  Building2,
  Check,
  Download,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Tags,
  Trash2,
  Unlock,
  Upload,
  Webhook,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceContext";
import { formatMoney, ProviderBadge } from "@/components/NorthstarShell";

interface VirtualTagItem {
  token: string;
  key: string;
  overridable: boolean;
  preferred: boolean;
  backfill_until: string;
  values: Array<{
    token: string;
    name: string;
    filter?: string;
    percentages?: Array<{ value: string; pct: number }>;
  }>;
}

interface IntegrationItem {
  token: string;
  provider: string;
  account_identifier: string;
  account_name: string;
  status: string;
  last_updated: string;
}

export default function SettingsPage() {
  const { activeWorkspace } = useWorkspace();
  const [tab, setTab] = useState<"virtual-tags" | "integrations" | "msp" | "governance">("virtual-tags");

  const [vtags, setVtags] = useState<VirtualTagItem[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationItem[]>([]);
  const [providers, setProviders] = useState<Array<{ id: string; name: string; category: string }>>([]);
  const [uploads, setUploads] = useState<Array<{ token: string; filename: string; row_count: number; total_amount: number; created_at: string }>>([]);
  const [gov, setGov] = useState<{
    billing_rules: Array<{ token: string; title: string; type: string; provider: string; percentage: string }>;
    managed_accounts: Array<{ token: string; name: string; contact_email: string; payment_terms_days: number }>;
    invoices: Array<{ token: string; invoice_number: string; account_name: string; billing_period_start: string; billing_period_end: string; total: number; status: string }>;
    teams: Array<{ token: string; name: string; description: string }>;
    access_policies: Array<{ token: string; title: string; document_json: string }>;
    audit_logs: Array<{ token: string; user_email: string; action: string; object_type: string; summary: string; created_at: string }>;
    ingest_tokens: Array<{ token_id: string; description: string; token_preview: string }>;
    exchange_rates: Array<{ base_currency_code: string; currency_code: string; rate: number }>;
  }>({
    billing_rules: [],
    managed_accounts: [],
    invoices: [],
    teams: [],
    access_policies: [],
    audit_logs: [],
    ingest_tokens: [],
    exchange_rates: [],
  });

  // Virtual Tag Form
  const [vtKey, setVtKey] = useState("");
  const [vtValName, setVtValName] = useState("");
  const [vtFilter, setVtFilter] = useState("costs.provider = 'aws'");
  const [vtOverridable, setVtOverridable] = useState(true);

  // Integration + CSV upload
  const [newProv, setNewProv] = useState("custom_provider");
  const [newAcctName, setNewAcctName] = useState("");
  const [uploadTarget, setUploadTarget] = useState("");
  const [csvText, setCsvText] = useState(
    "accrued_at,provider,service,region,account_id,resource_id,amount,team,environment\n2026-12-20,custom_provider,GPU Cluster Batch,us-east-1,ml-batch-01,node-h100-01,1850.00,ai-platform,production\n2026-12-20,custom_provider,Vector Search,us-east-1,ml-batch-01,qdrant-prod-01,420.50,data-eng,production"
  );
  const [uploadResult, setUploadResult] = useState<string | null>(null);

  // MSP Forms
  const [ruleTitle, setRuleTitle] = useState("");
  const [rulePct, setRulePct] = useState("10.0");
  const [teamName, setTeamName] = useState("");

  // Sync, Webhooks, Locks, SSO, LLM
  const [syncData, setSyncData] = useState<{
    credentials: Array<{ token: string; provider: string; label: string; endpoint_url: string; last_sync_status: string; last_rows_imported: number }>;
    webhooks: Array<{ token: string; name: string; channel_type: string; webhook_url: string; last_status: string }>;
    sso_connections: Array<{ token: string; managed_account_token: string; idp_metadata_url: string; entity_id: string; sso_url: string; status: string }>;
    llm: { provider: string; configured: boolean };
  }>({ credentials: [], webhooks: [], sso_connections: [], llm: { provider: "local", configured: false } });
  const [locks, setLocks] = useState<Array<{ token: string; integration_token: string; locked_until: string; reason: string; status: string }>>([]);
  const [enrichment, setEnrichment] = useState<Array<{ token: string; title: string; source_type: string; records_enriched: number; status: string }>>([]);
  const [notifList, setNotifList] = useState<Array<{ token: string; title: string; frequency: string }>>([]);

  const [credProvider, setCredProvider] = useState("open_ai");
  const [credLabel, setCredLabel] = useState("");
  const [credUrl, setCredUrl] = useState("");
  const [credKey, setCredKey] = useState("");
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const [hookName, setHookName] = useState("");
  const [hookType, setHookType] = useState("slack");
  const [hookUrl, setHookUrl] = useState("");
  const [hookMsg, setHookMsg] = useState<string | null>(null);

  const [ssoUrl, setSsoUrl] = useState("https://idp.acme-software.io/sso/saml");
  const [ssoEntity, setSsoEntity] = useState("urn:northstar:acme-sso");
  const [llmProv, setLlmProv] = useState("local");
  const [llmKey, setLlmKey] = useState("");
  const [llmSaved, setLlmSaved] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t === "integrations" || t === "msp" || t === "governance") setTab(t);
    }
  }, []);

  const loadAll = async () => {
    const [vtRes, intRes, govRes, syRes, lckRes, enrRes, ntfRes] = await Promise.all([
      fetch(`/api/v2/virtual_tag_configs?workspace_token=${activeWorkspace}`).then((r) => r.json()),
      fetch(`/api/v2/integrations?workspace_token=${activeWorkspace}`).then((r) => r.json()),
      fetch(`/api/v2/governance?workspace_token=${activeWorkspace}`).then((r) => r.json()),
      fetch(`/api/v2/sync?workspace_token=${activeWorkspace}`).then((r) => r.json()),
      fetch(`/api/v2/data_import_locks?workspace_token=${activeWorkspace}`).then((r) => r.json()),
      fetch(`/api/v2/enrichment_sources?workspace_token=${activeWorkspace}`).then((r) => r.json()),
      fetch(`/api/v2/report_notifications?workspace_token=${activeWorkspace}`).then((r) => r.json()),
    ]);
    setVtags(vtRes.virtual_tag_configs ?? []);
    const ints = intRes.integrations ?? [];
    setIntegrations(ints);
    setProviders(intRes.supported_providers ?? []);
    setUploads(intRes.uploads ?? []);
    if (ints.length && !uploadTarget) setUploadTarget(ints[0].token);
    setGov(govRes);
    setSyncData(syRes);
    setLlmProv(syRes.llm?.provider || "local");
    setLocks(lckRes.data_import_locks ?? []);
    setEnrichment(enrRes.enrichment_sources ?? []);
    setNotifList(ntfRes.report_notifications ?? []);
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkspace]);

  const createVTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vtKey.trim() || !vtValName.trim()) return;
    await fetch(`/api/v2/virtual_tag_configs?workspace_token=${activeWorkspace}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        key: vtKey.trim(),
        overridable: vtOverridable,
        values: [{ name: vtValName.trim(), filter: vtFilter }],
      }),
    });
    setVtKey("");
    setVtValName("");
    await loadAll();
  };

  const connectIntegration = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/v2/integrations?workspace_token=${activeWorkspace}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: newProv,
        account_name: newAcctName.trim() || `${newProv.toUpperCase()} Connected`,
      }),
    });
    if (res.ok) {
      const created = await res.json();
      setUploadTarget(created.token);
      setNewAcctName("");
      await loadAll();
    }
  };

  const uploadCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadTarget) return;
    const res = await fetch(
      `/api/v2/integrations/${uploadTarget}/costs.csv?workspace_token=${activeWorkspace}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: "focus-custom-upload.csv", csv: csvText }),
      }
    );
    const data = await res.json();
    if (res.ok) {
      setUploadResult(`Imported ${data.rows_imported} rows (${formatMoney(data.total_amount)}) into warehouse!`);
      await loadAll();
    } else {
      setUploadResult(data.errors?.[0] || "Upload failed");
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-5">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Settings, Virtual Tags & Governance</h1>
        <p className="text-xs text-gray-500">
          Dynamic Virtual Tag rules, 58-provider integrations, FOCUS/CUR CSV ingestion, MSP invoicing, RBAC, and Audit Logs
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-6 border-b border-[#e4e5ea] text-[13px] font-medium">
        {[
          { id: "virtual-tags", label: `Virtual Tags (${vtags.length})`, icon: Tags },
          { id: "integrations", label: `Integrations & CSV (${integrations.length})`, icon: Upload },
          { id: "msp", label: "MSP Invoicing & Billing Rules", icon: Building2 },
          { id: "governance", label: "Teams, RBAC & Audit Logs", icon: Shield },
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

      {/* Virtual Tags Tab */}
      {tab === "virtual-tags" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            {vtags.map((vt) => (
              <div key={vt.token} className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-md bg-[#f5f3ff] text-[#6256ff] font-mono-code text-xs font-bold">
                      tag:{vt.key}
                    </span>
                    {vt.overridable && (
                      <span className="text-[11px] px-2 py-0.5 rounded bg-gray-100 text-gray-600">
                        Overridable
                      </span>
                    )}
                    <span className="text-[11px] text-gray-400">Backfill: {vt.backfill_until}</span>
                  </div>
                  <button
                    onClick={async () => {
                      await fetch(`/api/v2/virtual_tag_configs?token=${vt.token}`, { method: "DELETE" });
                      await loadAll();
                    }}
                    className="text-gray-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2">
                  {vt.values.map((val, idx) => (
                    <div key={val.token} className="p-3 rounded-lg bg-gray-50 border border-gray-200 text-xs space-y-1">
                      <div className="flex items-center justify-between font-semibold text-gray-900">
                        <span>
                          #{idx + 1} {val.name}
                        </span>
                        {val.percentages && (
                          <span className="text-[#6256ff]">
                            Split: {val.percentages.map((p) => `${p.value} ${p.pct}%`).join(" / ")}
                          </span>
                        )}
                      </div>
                      <div className="font-mono-code text-gray-600">
                        {val.filter || "(Catch-all remaining costs)"}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={createVTag} className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-gray-900">Create Virtual Tag Rule</h3>
            <input
              required
              value={vtKey}
              onChange={(e) => setVtKey(e.target.value)}
              placeholder="Tag key (e.g. cost_owner)"
              className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-2 font-mono-code"
            />
            <input
              required
              value={vtValName}
              onChange={(e) => setVtValName(e.target.value)}
              placeholder="Value label (e.g. Core Infra)"
              className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-2"
            />
            <textarea
              rows={3}
              value={vtFilter}
              onChange={(e) => setVtFilter(e.target.value)}
              className="w-full text-xs font-mono-code border border-[#e4e5ea] rounded-md p-2"
            />
            <label className="flex items-center gap-2 text-xs text-gray-700">
              <input
                type="checkbox"
                checked={vtOverridable}
                onChange={(e) => setVtOverridable(e.target.checked)}
                className="accent-[#7b57ff]"
              />
              Override provider-supplied tags
            </label>
            <button
              type="submit"
              className="w-full py-2 rounded-md bg-[#7b57ff] text-white text-xs font-semibold hover:bg-[#6256ff]"
            >
              Create & Apply Immediately
            </button>
          </form>
        </div>
      )}

      {/* Integrations & CSV Ingestion Tab */}
      {tab === "integrations" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white border border-[#e4e5ea] rounded-xl overflow-hidden">
              <table className="w-full text-[13px]">
                <thead className="bg-gray-50 border-b border-[#e4e5ea] text-xs text-gray-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">Provider</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Account / Name</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Identifier</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {integrations.map((it) => (
                    <tr key={it.token}>
                      <td className="px-4 py-2.5">
                        <ProviderBadge provider={it.provider} />
                      </td>
                      <td className="px-4 py-2.5 font-medium text-gray-900">{it.account_name}</td>
                      <td className="px-4 py-2.5 font-mono-code text-xs text-gray-500">{it.account_identifier}</td>
                      <td className="px-4 py-2.5 text-right">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-xs font-medium">
                          {it.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {uploads.length > 0 && (
              <div className="bg-white border border-[#e4e5ea] rounded-xl p-4 space-y-2">
                <h3 className="text-xs font-semibold uppercase text-gray-400">Recent CSV / FOCUS Uploads</h3>
                {uploads.map((u) => (
                  <div key={u.token} className="flex justify-between text-xs py-1 border-b border-gray-50">
                    <span className="font-mono-code">{u.filename} ({u.row_count} rows)</span>
                    <span className="font-mono-code font-semibold text-gray-900">{formatMoney(u.total_amount)}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Live Cloud / LLM Sync & Data Import Locks */}
            <div className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                  <RefreshCw className="w-4 h-4 text-[#7b57ff]" /> Live Provider Credential Sync (BYO Keys / Remote CSV)
                </h3>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await fetch(`/api/v2/sync?workspace_token=${activeWorkspace}`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      kind: "add_credential",
                      payload: { provider: credProvider, label: credLabel || credProvider, endpoint_url: credUrl, api_key: credKey },
                    }),
                  });
                  setCredLabel("");
                  setCredUrl("");
                  setCredKey("");
                  await loadAll();
                }}
                className="grid grid-cols-1 sm:grid-cols-4 gap-2"
              >
                <select value={credProvider} onChange={(e) => setCredProvider(e.target.value)} className="text-xs border border-[#e4e5ea] rounded px-2 py-1.5 bg-white">
                  <option value="open_ai">OpenAI Org Costs</option>
                  <option value="custom_provider">Remote FOCUS CSV URL</option>
                  <option value="aws">AWS CUR URL</option>
                </select>
                <input value={credLabel} onChange={(e) => setCredLabel(e.target.value)} placeholder="Account label" className="text-xs border border-[#e4e5ea] rounded px-2.5 py-1.5" />
                <input value={credUrl} onChange={(e) => setCredUrl(e.target.value)} placeholder="Optional endpoint/CSV URL" className="text-xs border border-[#e4e5ea] rounded px-2.5 py-1.5" />
                <div className="flex gap-1.5">
                  <input type="password" value={credKey} onChange={(e) => setCredKey(e.target.value)} placeholder="API key / Bearer" className="flex-1 min-w-0 text-xs border border-[#e4e5ea] rounded px-2 py-1.5" />
                  <button type="submit" className="px-3 py-1.5 rounded bg-[#7b57ff] text-white text-xs font-semibold">Save</button>
                </div>
              </form>
              {syncData.credentials.map((c) => (
                <div key={c.token} className="flex items-center justify-between text-xs p-2.5 rounded bg-gray-50 border border-gray-200">
                  <div>
                    <span className="font-semibold text-gray-900">{c.label}</span>{" "}
                    <span className="font-mono-code text-gray-500">({c.provider})</span>
                    <div className="text-[11px] text-gray-400">Status: {c.last_sync_status} • Rows: {c.last_rows_imported}</div>
                  </div>
                  <button
                    onClick={async () => {
                      const res = await fetch(`/api/v2/sync?workspace_token=${activeWorkspace}`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ kind: "run_sync", payload: { token: c.token } }),
                      });
                      const d = await res.json();
                      setSyncMsg(d.detail || "Sync complete");
                      await loadAll();
                    }}
                    className="px-3 py-1 rounded bg-white border border-[#7b57ff] text-[#6256ff] font-semibold hover:bg-[#f5f3ff]"
                  >
                    Sync Now
                  </button>
                </div>
              ))}
              {syncMsg && <div className="text-xs text-[#6256ff] font-medium">{syncMsg}</div>}
            </div>

            {/* Outbound Webhooks + Data Import Locks */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white border border-[#e4e5ea] rounded-xl p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase text-gray-500 flex items-center gap-1.5">
                  <Webhook className="w-3.5 h-3.5 text-[#7b57ff]" /> Outbound Slack / Teams Webhooks
                </h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await fetch(`/api/v2/sync?workspace_token=${activeWorkspace}`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        kind: "add_webhook",
                        payload: { name: hookName || "FinOps Channel", channel_type: hookType, webhook_url: hookUrl },
                      }),
                    });
                    setHookName("");
                    setHookUrl("");
                    await loadAll();
                  }}
                  className="space-y-2"
                >
                  <div className="flex gap-1.5">
                    <select value={hookType} onChange={(e) => setHookType(e.target.value)} className="text-xs border border-[#e4e5ea] rounded px-2 py-1 bg-white">
                      <option value="slack">Slack</option>
                      <option value="teams">MS Teams</option>
                      <option value="webhook">Webhook</option>
                    </select>
                    <input value={hookName} onChange={(e) => setHookName(e.target.value)} placeholder="Channel name" className="flex-1 text-xs border border-[#e4e5ea] rounded px-2 py-1" />
                  </div>
                  <div className="flex gap-1.5">
                    <input required value={hookUrl} onChange={(e) => setHookUrl(e.target.value)} placeholder="https://hooks.slack.com/services/..." className="flex-1 text-xs border border-[#e4e5ea] rounded px-2 py-1 font-mono-code" />
                    <button type="submit" className="px-2.5 py-1 rounded bg-[#7b57ff] text-white text-xs">Add</button>
                  </div>
                </form>
                {syncData.webhooks.map((w) => (
                  <div key={w.token} className="flex items-center justify-between text-xs py-1.5 border-t border-gray-100">
                    <span className="truncate font-medium">{w.name} ({w.last_status})</span>
                    <button
                      onClick={async () => {
                        const r = await fetch(`/api/v2/sync?workspace_token=${activeWorkspace}`, {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ kind: "test_webhook", payload: {} }),
                        });
                        const d = await r.json();
                        setHookMsg(`Dispatched to ${d.results?.length || 0} webhook(s)`);
                        await loadAll();
                      }}
                      className="px-2 py-0.5 rounded border border-gray-200 hover:bg-gray-50 text-[11px]"
                    >
                      Test
                    </button>
                  </div>
                ))}
                {hookMsg && <div className="text-[11px] text-[#6256ff]">{hookMsg}</div>}
              </div>

              <div className="bg-white border border-[#e4e5ea] rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase text-gray-500 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-600" /> Data Import Locks & Enrichment
                  </h3>
                  <button
                    onClick={async () => {
                      await fetch(`/api/v2/data_import_locks?workspace_token=${activeWorkspace}`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ locked_until: "2026-12-15", reason: "Month-end close" }),
                      });
                      await loadAll();
                    }}
                    className="text-[11px] px-2 py-0.5 rounded bg-gray-100 hover:bg-gray-200"
                  >
                    + Lock Period
                  </button>
                </div>
                {locks.map((l) => (
                  <div key={l.token} className="flex items-center justify-between text-xs py-1.5 border-b border-gray-100">
                    <div>
                      <span className="font-mono-code font-semibold">{l.locked_until}</span>{" "}
                      <span className="text-gray-500">({l.status})</span>
                    </div>
                    {l.status === "locked" && (
                      <button
                        onClick={async () => {
                          await fetch(`/api/v2/data_import_locks/${l.token}/unlock`, { method: "POST" });
                          await loadAll();
                        }}
                        className="inline-flex items-center gap-1 text-[11px] text-[#6256ff] hover:underline"
                      >
                        <Unlock className="w-3 h-3" /> Unlock
                      </button>
                    )}
                  </div>
                ))}
                {enrichment.map((es) => (
                  <div key={es.token} className="text-[11px] text-gray-600 pt-1">
                    Enrichment: <strong>{es.title}</strong> ({es.records_enriched.toLocaleString()} rows)
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <form onSubmit={connectIntegration} className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-gray-900">Connect Provider</h3>
              <select
                value={newProv}
                onChange={(e) => setNewProv(e.target.value)}
                className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-2 bg-white"
              >
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.category})
                  </option>
                ))}
              </select>
              <input
                value={newAcctName}
                onChange={(e) => setNewAcctName(e.target.value)}
                placeholder="Account display name"
                className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-2"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-md bg-[#7b57ff] text-white text-xs font-semibold"
              >
                + Connect Integration
              </button>
            </form>

            <form onSubmit={uploadCsv} className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-[#7b57ff]" /> Ingest FOCUS / Custom CSV
              </h3>
              <select
                value={uploadTarget}
                onChange={(e) => setUploadTarget(e.target.value)}
                className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-2 bg-white"
              >
                {integrations.map((it) => (
                  <option key={it.token} value={it.token}>
                    {it.account_name} ({it.provider})
                  </option>
                ))}
              </select>
              <textarea
                rows={5}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full text-[11px] font-mono-code border border-[#e4e5ea] rounded-md p-2"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-md border border-[#7b57ff] text-[#6256ff] hover:bg-[#f5f3ff] text-xs font-semibold"
              >
                Upload & Ingest Rows
              </button>
              {uploadResult && <div className="text-xs text-emerald-700 font-medium">{uploadResult}</div>}
            </form>
          </div>
        </div>
      )}

      {/* MSP Invoicing & Billing Rules */}
      {tab === "msp" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-gray-900">MSP Invoices</h3>
                <button
                  onClick={async () => {
                    await fetch(`/api/v2/governance?workspace_token=${activeWorkspace}`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ kind: "invoice", payload: { total: 51840.25 } }),
                    });
                    await loadAll();
                  }}
                  className="px-3 py-1.5 rounded-md bg-[#7b57ff] text-white text-xs font-semibold"
                >
                  + Generate Draft Invoice
                </button>
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-500">
                    <th className="py-2 text-left">Invoice #</th>
                    <th className="py-2 text-left">Managed Account</th>
                    <th className="py-2 text-left">Period</th>
                    <th className="py-2 text-right">Total</th>
                    <th className="py-2 text-right">Status / Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {gov.invoices.map((inv) => (
                    <tr key={inv.token}>
                      <td className="py-2.5 font-mono-code font-semibold">{inv.invoice_number}</td>
                      <td className="py-2.5">{inv.account_name}</td>
                      <td className="py-2.5 text-gray-500">
                        {inv.billing_period_start} → {inv.billing_period_end}
                      </td>
                      <td className="py-2.5 text-right font-mono-code font-bold">{formatMoney(inv.total)}</td>
                      <td className="py-2.5 text-right space-x-1.5">
                        <a
                          href={`/api/v2/invoices/${inv.token}/download`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#e4e5ea] bg-white hover:bg-gray-50 text-[11px] font-semibold text-gray-700"
                        >
                          <Download className="w-3 h-3" /> PDF
                        </a>
                        {inv.status === "draft" ? (
                          <button
                            onClick={async () => {
                              await fetch(`/api/v2/invoices/${inv.token}/action?workspace_token=${activeWorkspace}`, {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ action: "send_and_approve" }),
                              });
                              await loadAll();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
                          >
                            <Check className="w-3 h-3" /> Send & Approve
                          </button>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                            {inv.status}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-2">
              <h3 className="text-sm font-bold text-gray-900">Billing Rules</h3>
              {gov.billing_rules.map((br) => (
                <div key={br.token} className="flex items-center justify-between text-xs py-2 border-b border-gray-100">
                  <span className="font-medium text-gray-800">{br.title}</span>
                  <span className="font-mono-code text-[#6256ff]">
                    {br.provider.toUpperCase()} +{br.percentage}%
                  </span>
                </div>
              ))}
            </div>

            {/* SAML SSO for Managed Accounts */}
            <div className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-gray-900">Managed Account SAML SSO</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await fetch(`/api/v2/sync?workspace_token=${activeWorkspace}`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ kind: "save_sso", payload: { sso_url: ssoUrl, entity_id: ssoEntity } }),
                  });
                  await loadAll();
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                <input value={ssoEntity} onChange={(e) => setSsoEntity(e.target.value)} placeholder="Entity ID" className="text-xs border border-[#e4e5ea] rounded px-2.5 py-1.5 font-mono-code" />
                <input value={ssoUrl} onChange={(e) => setSsoUrl(e.target.value)} placeholder="IdP SSO URL" className="text-xs border border-[#e4e5ea] rounded px-2.5 py-1.5 font-mono-code" />
                <button type="submit" className="px-3 py-1.5 rounded bg-[#7b57ff] text-white text-xs font-semibold">Save SAML SSO</button>
              </form>
              {syncData.sso_connections.map((s) => (
                <div key={s.token} className="text-xs bg-gray-50 p-2 rounded border border-gray-200 flex justify-between">
                  <span className="font-mono-code">{s.entity_id} → {s.sso_url}</span>
                  <span className="text-emerald-700 font-semibold">{s.status}</span>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!ruleTitle.trim()) return;
              await fetch(`/api/v2/governance?workspace_token=${activeWorkspace}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  kind: "billing_rule",
                  payload: { title: ruleTitle.trim(), percentage: rulePct, provider: "aws" },
                }),
              });
              setRuleTitle("");
              await loadAll();
            }}
            className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-semibold text-gray-900">Add Billing Rule</h3>
            <input
              required
              value={ruleTitle}
              onChange={(e) => setRuleTitle(e.target.value)}
              placeholder="Rule title (e.g. Support Fee +5%)"
              className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-2"
            />
            <input
              type="number"
              step="0.1"
              value={rulePct}
              onChange={(e) => setRulePct(e.target.value)}
              placeholder="Percentage adjustment"
              className="w-full text-xs border border-[#e4e5ea] rounded-md px-3 py-2"
            />
            <button type="submit" className="w-full py-2 rounded-md bg-[#7b57ff] text-white text-xs font-semibold">
              <Plus className="w-3.5 h-3.5 inline" /> Create Billing Rule
            </button>
          </form>
        </div>
      )}

      {/* Governance, Teams, RBAC, Audit Logs */}
      {tab === "governance" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900">Teams & RBAC Access Policies</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!teamName.trim()) return;
                  await fetch(`/api/v2/governance?workspace_token=${activeWorkspace}`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ kind: "team", payload: { name: teamName.trim() } }),
                  });
                  setTeamName("");
                  await loadAll();
                }}
                className="flex gap-1.5"
              >
                <input
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="New team..."
                  className="text-xs border border-[#e4e5ea] rounded px-2 py-1"
                />
                <button type="submit" className="px-2.5 py-1 rounded bg-[#7b57ff] text-white text-xs">
                  Add
                </button>
              </form>
            </div>
            {gov.teams.map((tm) => (
              <div key={tm.token} className="p-2.5 rounded bg-gray-50 border border-gray-200 text-xs">
                <div className="font-semibold text-gray-900">{tm.name}</div>
                <div className="text-gray-500">{tm.description || tm.token}</div>
              </div>
            ))}
            <div className="pt-2 border-t border-gray-100 space-y-2">
              <div className="text-xs font-semibold text-gray-600 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#7b57ff]" /> Ingest Tokens & Exchange Rates
              </div>
              {gov.ingest_tokens.map((tok) => (
                <div key={tok.token_id} className="flex justify-between text-xs font-mono-code bg-gray-50 px-2.5 py-1.5 rounded">
                  <span>{tok.description}</span>
                  <span className="text-gray-500">{tok.token_preview}</span>
                </div>
              ))}
              <div className="flex flex-wrap gap-2 pt-1">
                {gov.exchange_rates.map((fx) => (
                  <span key={fx.currency_code} className="text-[11px] font-mono-code px-2 py-0.5 rounded bg-gray-100">
                    1 {fx.base_currency_code} = {fx.rate} {fx.currency_code}
                  </span>
                ))}
              </div>
              <div className="pt-3 border-t border-gray-100 space-y-2">
                <div className="text-xs font-semibold text-gray-600 flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5 text-[#7b57ff]" /> Scheduled Report Notifications
                </div>
                {notifList.map((n) => (
                  <div key={n.token} className="text-xs flex justify-between bg-gray-50 px-2.5 py-1.5 rounded">
                    <span>{n.title}</span>
                    <span className="text-gray-500">{n.frequency}</span>
                  </div>
                ))}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const r = await fetch(`/api/v2/sync?workspace_token=${activeWorkspace}`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ kind: "save_llm", payload: { provider: llmProv, api_key: llmKey } }),
                  });
                  if (r.ok) {
                    setLlmSaved(`Saved (${llmProv})`);
                    setLlmKey("");
                    await loadAll();
                  }
                }}
                className="pt-3 border-t border-gray-100 space-y-2"
              >
                <div className="text-xs font-semibold text-gray-600">
                  FinOps Agent External LLM (Optional BYO Key)
                </div>
                <div className="flex gap-1.5">
                  <select value={llmProv} onChange={(e) => setLlmProv(e.target.value)} className="text-xs border border-[#e4e5ea] rounded px-2 py-1 bg-white">
                    <option value="local">Local Deterministic (Default)</option>
                    <option value="openai">OpenAI (gpt-4o-mini)</option>
                    <option value="anthropic">Anthropic (claude-sonnet-4)</option>
                  </select>
                  <input type="password" value={llmKey} onChange={(e) => setLlmKey(e.target.value)} placeholder="sk-... (optional)" className="flex-1 text-xs border border-[#e4e5ea] rounded px-2 py-1" />
                  <button type="submit" className="px-2.5 py-1 rounded bg-[#7b57ff] text-white text-xs font-semibold">Save</button>
                </div>
                {llmSaved && <div className="text-[11px] text-emerald-700">{llmSaved}</div>}
              </form>
            </div>
          </div>

          <div className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-gray-900">Audit Logs</h3>
            <div className="max-h-96 overflow-y-auto divide-y divide-gray-100 text-xs">
              {gov.audit_logs.map((al) => (
                <div key={al.token} className="py-2.5 space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-gray-900">{al.summary}</span>
                    <span className="px-1.5 py-0.5 rounded bg-[#f5f3ff] text-[#6256ff] font-mono-code text-[10px]">
                      {al.action}
                    </span>
                  </div>
                  <div className="text-[11px] text-gray-400">
                    {al.user_email} • {al.object_type} • {al.created_at.slice(0, 19)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
