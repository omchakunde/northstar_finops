"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeftRight, Download, Search, Server, X } from "lucide-react";

interface Ec2Instance {
  instance_type: string;
  family: string;
  generation?: string;
  vCPU: number;
  memory: number;
  ECU?: string | number;
  arch?: string[];
  network_performance: string;
  physical_processor?: string;
  GPU?: number;
  GPU_model?: string | null;
  engine?: string;
  ondemand_us_east_1?: string;
  reserved_1yr?: string;
  selected_pricing?: {
    ondemand?: string | null;
    spot_avg?: string | null;
    pct_savings_od?: number | null;
    reserved_1yr?: string | null;
    reserved_3yr?: string | null;
  };
}

export default function InstancesPage() {
  const [service, setService] = useState<"ec2" | "rds" | "cache" | "azure" | "gcp">("ec2");
  const [q, setQ] = useState("");
  const [region, setRegion] = useState("us-east-1");
  const [os, setOs] = useState<"linux" | "mswin">("linux");
  const [unit, setUnit] = useState<"hourly" | "monthly" | "yearly">("hourly");
  const [family, setFamily] = useState("all");
  const [minVcpu, setMinVcpu] = useState("0");
  const [instances, setInstances] = useState<Ec2Instance[]>([]);
  const [families, setFamilies] = useState<string[]>([]);
  const [compareSet, setCompareSet] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams({
      service,
      q,
      region,
      os,
      family,
      min_vcpu: minVcpu,
    });
    fetch(`/api/instances?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        setInstances(d.instances ?? []);
        if (d.families) setFamilies(d.families);
      })
      .catch(() => {});
  }, [service, q, region, os, family, minVcpu]);

  const multiplier = unit === "hourly" ? 1 : unit === "monthly" ? 730 : 8760;
  const suffix = unit === "hourly" ? "/hr" : unit === "monthly" ? "/mo" : "/yr";

  const formatRate = (raw: string | null | undefined) => {
    if (!raw) return "—";
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= 0) return "—";
    return `$${(num * multiplier).toFixed(unit === "hourly" ? 4 : 2)}${suffix}`;
  };

  const toggleCompare = (name: string) => {
    setCompareSet((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : prev.length < 4 ? [...prev, name] : prev
    );
  };

  const exportCsv = () => {
    const header = "instance_type,family,vCPU,memory_gib,network,ondemand,spot_avg";
    const rows = instances.map((i) => {
      const od = i.selected_pricing?.ondemand ?? i.ondemand_us_east_1 ?? "";
      const sp = i.selected_pricing?.spot_avg ?? "";
      return [i.instance_type, `"${i.family}"`, i.vCPU, i.memory, `"${i.network_performance}"`, od, sp].join(",");
    });
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `instances-northstar-${service}-${region}.csv`;
    a.click();
  };

  const comparedItems = instances.filter((i) => compareSet.includes(i.instance_type));

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-5">
      {/* Instance comparison header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Server className="w-5 h-5 text-[#7b57ff]" />
            <h1 className="text-xl font-bold text-gray-900">
              Cloud Instance Comparison <span className="text-xs font-mono-code text-gray-400">Northstar</span>
            </h1>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            AWS EC2 specifications and multi-region pricing, plus RDS, ElastiCache, Azure, and GCP
          </p>
        </div>

        <div className="flex items-center gap-2">
          {compareSet.length > 0 && (
            <button
              onClick={() => setShowCompare(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#7b57ff] text-white text-xs font-semibold"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" /> Compare ({compareSet.length})
            </button>
          )}
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#e4e5ea] bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {/* Service tabs: EC2, RDS, cache, Azure, GCP */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#e4e5ea] pb-3">
        {[
          { id: "ec2", label: "AWS EC2" },
          { id: "rds", label: "AWS RDS" },
          { id: "cache", label: "AWS ElastiCache" },
          { id: "azure", label: "Azure VMs" },
          { id: "gcp", label: "GCP Compute" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setService(t.id as typeof service);
              setCompareSet([]);
            }}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition ${
              service === t.id
                ? "bg-[#7b57ff] text-white"
                : "bg-white border border-[#e4e5ea] text-gray-700 hover:bg-gray-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-[#e4e5ea] rounded-xl p-3.5 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[200px] relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter instance type (e.g. t3.micro, m6i, g5)..."
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-[#e4e5ea] rounded-md focus:outline-none focus:border-[#7b57ff]"
          />
        </div>
        {service === "ec2" && (
          <>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="text-xs border border-[#e4e5ea] rounded-md px-2.5 py-1.5 bg-white"
            >
              <option value="us-east-1">us-east-1 (N. Virginia)</option>
              <option value="us-west-2">us-west-2 (Oregon)</option>
              <option value="eu-west-1">eu-west-1 (Ireland)</option>
            </select>
            <select
              value={os}
              onChange={(e) => setOs(e.target.value as "linux" | "mswin")}
              className="text-xs border border-[#e4e5ea] rounded-md px-2.5 py-1.5 bg-white"
            >
              <option value="linux">Linux On-Demand / Spot</option>
              <option value="mswin">Windows</option>
            </select>
            <select
              value={family}
              onChange={(e) => setFamily(e.target.value)}
              className="text-xs border border-[#e4e5ea] rounded-md px-2.5 py-1.5 bg-white"
            >
              <option value="all">All Families</option>
              {families.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <select
              value={minVcpu}
              onChange={(e) => setMinVcpu(e.target.value)}
              className="text-xs border border-[#e4e5ea] rounded-md px-2.5 py-1.5 bg-white"
            >
              <option value="0">Any vCPU</option>
              <option value="4">4+ vCPUs</option>
              <option value="8">8+ vCPUs</option>
              <option value="16">16+ vCPUs</option>
              <option value="32">32+ vCPUs</option>
              <option value="64">64+ vCPUs</option>
            </select>
          </>
        )}
        <select
          value={unit}
          onChange={(e) => setUnit(e.target.value as typeof unit)}
          className="text-xs border border-[#e4e5ea] rounded-md px-2.5 py-1.5 bg-white font-semibold text-[#6256ff]"
        >
          <option value="hourly">Hourly</option>
          <option value="monthly">Monthly (730h)</option>
          <option value="yearly">Yearly</option>
        </select>
      </div>

      {/* Instances Table */}
      <div className="bg-white border border-[#e4e5ea] rounded-xl overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead className="bg-gray-50 border-b border-[#e4e5ea] text-xs text-gray-600">
            <tr>
              <th className="px-3 py-2.5 text-left font-semibold">Cmp</th>
              <th className="px-3 py-2.5 text-left font-semibold">API Name</th>
              <th className="px-3 py-2.5 text-left font-semibold">Family</th>
              <th className="px-3 py-2.5 text-right font-semibold">vCPUs</th>
              <th className="px-3 py-2.5 text-right font-semibold">Memory</th>
              <th className="px-3 py-2.5 text-right font-semibold">GPUs</th>
              <th className="px-3 py-2.5 text-left font-semibold">Network</th>
              <th className="px-3 py-2.5 text-right font-semibold text-[#6256ff]">On-Demand</th>
              <th className="px-3 py-2.5 text-right font-semibold text-emerald-700">Spot Avg</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {instances.map((i) => {
              const checked = compareSet.includes(i.instance_type);
              const od = i.selected_pricing?.ondemand ?? i.ondemand_us_east_1;
              const spot = i.selected_pricing?.spot_avg;
              return (
                <tr key={i.instance_type} className={checked ? "bg-[#f5f3ff]" : "hover:bg-gray-50"}>
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCompare(i.instance_type)}
                      className="accent-[#7b57ff]"
                    />
                  </td>
                  <td className="px-3 py-2 font-mono-code font-semibold text-gray-900">
                    {i.instance_type}
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-600">{i.family}</td>
                  <td className="px-3 py-2 text-right font-mono-code">{i.vCPU}</td>
                  <td className="px-3 py-2 text-right font-mono-code">{i.memory} GiB</td>
                  <td className="px-3 py-2 text-right font-mono-code text-xs">
                    {i.GPU ? `${i.GPU}× ${i.GPU_model || "GPU"}` : "—"}
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-600">{i.network_performance}</td>
                  <td className="px-3 py-2 text-right font-mono-code font-semibold text-gray-900">
                    {formatRate(od)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-code text-emerald-700">
                    {formatRate(spot)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Compare Modal */}
      {showCompare && comparedItems.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4"
          onClick={() => setShowCompare(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl bg-white rounded-xl border border-[#e4e5ea] shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900">Side-by-Side Instance Comparison</h2>
              <button onClick={() => setShowCompare(false)} className="text-gray-400 hover:text-gray-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {comparedItems.map((c) => (
                <div key={c.instance_type} className="border border-gray-200 rounded-lg p-3 space-y-2 text-xs">
                  <div className="font-mono-code font-bold text-sm text-[#6256ff]">{c.instance_type}</div>
                  <div>Family: {c.family}</div>
                  <div>vCPU: <strong>{c.vCPU}</strong></div>
                  <div>Memory: <strong>{c.memory} GiB</strong></div>
                  <div>Network: {c.network_performance}</div>
                  <div>On-Demand: <strong className="font-mono-code">{formatRate(c.selected_pricing?.ondemand ?? c.ondemand_us_east_1)}</strong></div>
                  <div>Spot: <strong className="font-mono-code text-emerald-700">{formatRate(c.selected_pricing?.spot_avg)}</strong></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
