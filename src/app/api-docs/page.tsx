"use client";

import React, { useState } from "react";
import { Code2, Play, Search } from "lucide-react";
import catalog from "@/data/northstar-api-catalog.json";

interface ApiOp {
  method: string;
  path: string;
  tag: string;
  summary: string;
  description: string;
  params: Array<{ name: string; in: string; required: boolean }>;
}

export default function ApiDocsPage() {
  const ops = (catalog as { operations: ApiOp[]; total_paths: number; total_operations: number }).operations;
  const [q, setQ] = useState("");
  const [selectedTag, setSelectedTag] = useState("All");
  const [testPath, setTestPath] = useState("/api/v2/cost_reports?with_summary=1");
  const [testMethod, setTestMethod] = useState<"GET" | "POST">("GET");
  const [testBody, setTestBody] = useState('{\n  "title": "API Test Report",\n  "filter": "costs.provider = \'aws\'"\n}');
  const [responseText, setResponseText] = useState("");
  const [running, setRunning] = useState(false);

  const tags = ["All", ...new Set(ops.map((o) => o.tag)).values()];
  const filtered = ops.filter((o) => {
    if (selectedTag !== "All" && o.tag !== selectedTag) return false;
    if (q && !o.path.toLowerCase().includes(q.toLowerCase()) && !o.summary.toLowerCase().includes(q.toLowerCase())) {
      return false;
    }
    return true;
  });

  const runLiveRequest = async () => {
    setRunning(true);
    try {
      const res = await fetch(testPath, {
        method: testMethod,
        headers: testMethod === "POST" ? { "Content-Type": "application/json" } : undefined,
        body: testMethod === "POST" ? testBody : undefined,
      });
      const text = await res.text();
      try {
        setResponseText(JSON.stringify(JSON.parse(text), null, 2));
      } catch {
        setResponseText(text);
      }
    } catch (err) {
      setResponseText(String(err));
    }
    setRunning(false);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-5">
      <div>
        <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2">
          <Code2 className="w-5 h-5 text-[#7b57ff]" /> Northstar V2 API Explorer
        </h1>
        <p className="text-xs text-gray-500">
          Complete OpenAPI 3.0.1 specification ({catalog.total_paths} paths, {catalog.total_operations} operations) + Live Local Endpoint Playground
        </p>
      </div>

      {/* Live Request Playground */}
      <div className="bg-white border border-[#e4e5ea] rounded-xl p-5 space-y-3">
        <div className="text-xs font-semibold uppercase text-gray-400">Live Local API Playground</div>
        <div className="flex flex-wrap gap-2">
          <select
            value={testMethod}
            onChange={(e) => setTestMethod(e.target.value as "GET" | "POST")}
            className="text-xs font-mono-code font-bold border border-[#e4e5ea] rounded-md px-3 py-2 bg-gray-50"
          >
            <option value="GET">GET</option>
            <option value="POST">POST</option>
          </select>
          <input
            value={testPath}
            onChange={(e) => setTestPath(e.target.value)}
            className="flex-1 text-xs font-mono-code border border-[#e4e5ea] rounded-md px-3 py-2"
          />
          <button
            onClick={runLiveRequest}
            disabled={running}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#7b57ff] text-white text-xs font-semibold hover:bg-[#6256ff]"
          >
            <Play className="w-3.5 h-3.5" /> {running ? "Sending..." : "Send Request"}
          </button>
        </div>
        {testMethod === "POST" && (
          <textarea
            rows={4}
            value={testBody}
            onChange={(e) => setTestBody(e.target.value)}
            className="w-full text-xs font-mono-code border border-[#e4e5ea] rounded-md p-2.5"
          />
        )}
        {responseText && (
          <pre className="max-h-72 overflow-auto bg-[#0f172a] text-emerald-300 p-3.5 rounded-lg text-[11px] font-mono-code">
            {responseText}
          </pre>
        )}
      </div>

      {/* Spec Search */}
      <div className="flex flex-wrap gap-3">
        <div className="flex-1 min-w-[220px] relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search V2 endpoints (e.g. /cost_reports, /virtual_tag_configs, /budgets)..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#e4e5ea] rounded-lg"
          />
        </div>
        <select
          value={selectedTag}
          onChange={(e) => setSelectedTag(e.target.value)}
          className="text-xs bg-white border border-[#e4e5ea] rounded-lg px-3 py-2"
        >
          {tags.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-[#e4e5ea] rounded-xl overflow-hidden divide-y divide-gray-100">
        {filtered.map((op, idx) => (
          <div
            key={`${op.method}-${op.path}-${idx}`}
            onClick={() => {
              if (op.method === "GET" && !op.path.includes("{")) {
                setTestMethod("GET");
                setTestPath(`/api/v2${op.path}`);
              }
            }}
            className="px-4 py-3 hover:bg-[#f5f3ff]/40 cursor-pointer flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-bold font-mono-code w-16 text-center ${
                  op.method === "GET"
                    ? "bg-emerald-50 text-emerald-700"
                    : op.method === "POST"
                      ? "bg-indigo-50 text-indigo-700"
                      : op.method === "PUT" || op.method === "PATCH"
                        ? "bg-amber-50 text-amber-700"
                        : "bg-rose-50 text-rose-700"
                }`}
              >
                {op.method}
              </span>
              <span className="font-mono-code text-xs font-semibold text-gray-900">/v2{op.path}</span>
              <span className="text-xs text-gray-500 truncate">{op.summary}</span>
            </div>
            <span className="text-[11px] px-2 py-0.5 rounded bg-gray-100 text-gray-600">{op.tag}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
