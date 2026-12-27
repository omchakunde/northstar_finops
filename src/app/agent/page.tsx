"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Bot, ExternalLink, MessageSquarePlus, Send, Sparkles, User } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceContext";
import { formatMoney } from "@/components/NorthstarShell";

interface AgentMessage {
  role: "user" | "assistant";
  content: string;
  timestamp?: string;
  createdResource?: { type: string; token: string; title: string; url: string };
  table?: {
    columns: Array<{ key: string; title: string; type: string }>;
    rows: Array<Record<string, string | number | null>>;
    summary?: string;
  };
}

interface AgentThread {
  token: string;
  title: string;
  messages: AgentMessage[];
  updated_at: string;
}

export default function AgentPage() {
  const { activeWorkspace } = useWorkspace();
  const [threads, setThreads] = useState<AgentThread[]>([]);
  const [activeThread, setActiveThread] = useState<AgentThread | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const loadThreads = async () => {
    const res = await fetch(`/api/agent?workspace_token=${activeWorkspace}`);
    if (!res.ok) return;
    const data = (await res.json()) as { threads: AgentThread[] };
    setThreads(data.threads);
    if (!activeThread && data.threads.length > 0) {
      setActiveThread(data.threads[0]);
    }
  };

  useEffect(() => {
    setActiveThread(null);
    void loadThreads();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkspace]);

  const sendMessage = async (text?: string) => {
    const msg = (text ?? input).trim();
    if (!msg || sending) return;
    setSending(true);
    setInput("");

    const res = await fetch(`/api/agent?workspace_token=${activeWorkspace}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        thread_token: activeThread?.token,
        message: msg,
      }),
    });
    setSending(false);
    if (res.ok) {
      const data = (await res.json()) as {
        thread_token: string;
        messages: AgentMessage[];
      };
      const updated: AgentThread = {
        token: data.thread_token,
        title: activeThread?.title || msg.slice(0, 52),
        messages: data.messages,
        updated_at: new Date().toISOString(),
      };
      setActiveThread(updated);
      await loadThreads();
    }
  };

  const starters = [
    "Show open anomalies and top savings recommendations",
    "Show AWS spend for the last 6 months grouped by service",
    "What is the pricing and specs for g5.12xlarge?",
    "Create a cost report for AI and LLM spend",
    "Create a monthly budget of $320000",
    "Show Kubernetes efficiency by namespace",
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 grid grid-cols-1 lg:grid-cols-4 gap-5 min-h-[calc(100vh-5rem)]">
      {/* Threads Sidebar */}
      <aside className="bg-white border border-[#e4e5ea] rounded-xl p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm text-gray-900">
            <Sparkles className="w-4 h-4 text-[#7b57ff]" /> FinOps Agent
          </div>
          <button
            onClick={() => setActiveThread(null)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#f5f3ff] text-[#6256ff] text-xs font-medium hover:bg-indigo-100"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" /> New
          </button>
        </div>
        <div className="space-y-1 overflow-y-auto flex-1">
          {threads.map((t) => (
            <button
              key={t.token}
              onClick={() => setActiveThread(t)}
              className={`w-full text-left px-3 py-2 rounded-lg text-xs transition ${
                activeThread?.token === t.token
                  ? "bg-[#f5f3ff] text-[#6256ff] font-medium"
                  : "hover:bg-gray-50 text-gray-700"
              }`}
            >
              <div className="truncate">{t.title}</div>
              <div className="text-[10px] text-gray-400 mt-0.5">
                {t.messages.length} messages
              </div>
            </button>
          ))}
        </div>
      </aside>

      {/* Main Chat Pane */}
      <section className="lg:col-span-3 bg-white border border-[#e4e5ea] rounded-xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h1 className="text-sm font-bold text-gray-900">
              {activeThread ? activeThread.title : "New FinOps Agent Investigation"}
            </h1>
            <p className="text-[11px] text-gray-500">
              Connected to the workspace cost warehouse, VQL engine, recommendations, and the instance catalog
            </p>
          </div>
        </div>

        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[62vh]">
          {!activeThread && (
            <div className="py-6 space-y-4">
              <div className="text-center space-y-1">
                <div className="w-10 h-10 rounded-full bg-[#f5f3ff] text-[#7b57ff] flex items-center justify-center mx-auto">
                  <Bot className="w-5 h-5" />
                </div>
                <h2 className="text-base font-semibold text-gray-900">Ask anything about your cloud & AI spend</h2>
                <p className="text-xs text-gray-500">
                  Query costs, investigate anomalies, compare EC2 instances, or create Cost Reports and Budgets directly.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-w-2xl mx-auto">
                {starters.map((s) => (
                  <button
                    key={s}
                    onClick={() => void sendMessage(s)}
                    className="text-left p-3 rounded-lg border border-[#e4e5ea] hover:border-[#7b57ff] hover:bg-[#f5f3ff]/40 text-xs text-gray-700 transition"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeThread?.messages.map((m, idx) => (
            <div key={idx} className={`flex gap-3 ${m.role === "user" ? "justify-end" : ""}`}>
              {m.role === "assistant" && (
                <div className="w-7 h-7 rounded-full bg-[#7b57ff] text-white flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4" />
                </div>
              )}
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-[13px] space-y-2.5 ${
                  m.role === "user"
                    ? "bg-[#7b57ff] text-white"
                    : "bg-[#f9fafb] border border-[#e4e5ea] text-gray-800"
                }`}
              >
                <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>
                {m.createdResource && (
                  <Link
                    href={m.createdResource.url}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#7b57ff] text-[#6256ff] text-xs font-semibold hover:bg-[#f5f3ff]"
                  >
                    Open {m.createdResource.type}: {m.createdResource.title}
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                )}
                {m.table && m.table.rows.length > 0 && (
                  <div className="overflow-x-auto bg-white border border-gray-200 rounded-lg">
                    <table className="w-full text-xs">
                      <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                          {m.table.columns.map((c) => (
                            <th key={c.key} className="px-2.5 py-1.5 text-left font-semibold text-gray-600">
                              {c.title}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {m.table.rows.slice(0, 6).map((r, rIdx) => (
                          <tr key={rIdx}>
                            {m.table!.columns.map((c) => (
                              <td key={c.key} className="px-2.5 py-1.5 font-mono-code">
                                {c.type === "currency"
                                  ? formatMoney(Number(r[c.key] ?? 0))
                                  : c.type === "percent" && r[c.key] != null
                                    ? `${Number(r[c.key]).toFixed(1)}%`
                                    : String(r[c.key] ?? "—")}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
              {m.role === "user" && (
                <div className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="p-4 border-t border-gray-100 flex gap-2 bg-white"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask FinOps Agent (e.g. 'Show AWS spend by service' or 'Create a budget of $300000')..."
            className="flex-1 text-sm border border-[#e4e5ea] rounded-lg px-3.5 py-2 focus:outline-none focus:border-[#7b57ff]"
          />
          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7b57ff] hover:bg-[#6256ff] text-white text-xs font-semibold"
          >
            <Send className="w-3.5 h-3.5" /> {sending ? "Running..." : "Send"}
          </button>
        </form>
      </section>
    </div>
  );
}
