"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BookOpen,
  ChevronDown,
  Code2,
  Compass,
  Download,
  ExternalLink,
  HelpCircle,
  Plus,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Tags,
  X,
} from "lucide-react";
import { useWorkspace } from "./WorkspaceContext";

interface ExploreItem {
  kind: string;
  title: string;
  subtitle: string;
  href: string;
}

export function NorthstarLogo({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#0B1F3A" />
      <path
        fill="#F5C451"
        d="M16 3.5 18.8 12.1 27.5 16 18.8 19.9 16 28.5 13.2 19.9 4.5 16 13.2 12.1Z"
      />
      <path fill="#FFFFFF" d="M16 9.2 17.4 14.6 22.8 16 17.4 17.4 16 22.8 14.6 17.4 9.2 16 14.6 14.6Z" />
      <circle cx="16" cy="16" r="1.7" fill="#0B1F3A" />
    </svg>
  );
}

export function ProviderBadge({ provider }: { provider: string }) {
  const map: Record<string, { label: string; bg: string; fg: string }> = {
    aws: { label: "AWS", bg: "bg-amber-50 border-amber-200", fg: "text-amber-800" },
    gcp: { label: "GCP", bg: "bg-blue-50 border-blue-200", fg: "text-blue-700" },
    azure: { label: "Azure", bg: "bg-sky-50 border-sky-200", fg: "text-sky-700" },
    kubernetes: { label: "K8s", bg: "bg-indigo-50 border-indigo-200", fg: "text-indigo-700" },
    snowflake: { label: "Snowflake", bg: "bg-cyan-50 border-cyan-200", fg: "text-cyan-700" },
    datadog: { label: "Datadog", bg: "bg-purple-50 border-purple-200", fg: "text-purple-700" },
    open_ai: { label: "OpenAI", bg: "bg-emerald-50 border-emerald-200", fg: "text-emerald-700" },
    anthropic: { label: "Anthropic", bg: "bg-orange-50 border-orange-200", fg: "text-orange-700" },
    mongo: { label: "MongoDB", bg: "bg-green-50 border-green-200", fg: "text-green-700" },
    custom_provider: { label: "Custom", bg: "bg-violet-50 border-violet-200", fg: "text-violet-700" },
  };
  const info = map[provider.toLowerCase()] || {
    label: provider,
    bg: "bg-gray-50 border-gray-200",
    fg: "text-gray-700",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${info.bg} ${info.fg}`}
    >
      {info.label}
    </span>
  );
}

export function formatMoney(n: number | string | null | undefined, currency = "USD"): string {
  const num = Number(n ?? 0);
  if (!Number.isFinite(num)) return "$0.00";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function NorthstarShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { workspaces, activeWorkspace, setActiveWorkspace, refreshWorkspaces } = useWorkspace();

  const [wsOpen, setWsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [exploreQuery, setExploreQuery] = useState("");
  const [exploreItems, setExploreItems] = useState<ExploreItem[]>([]);
  const [openAnomalyCount, setOpenAnomalyCount] = useState(0);
  const [newWsName, setNewWsName] = useState("");
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<{ token: string; name: string; email: string; role: string } | null>(null);
  const [allUsers, setAllUsers] = useState<Array<{ token: string; name: string; email: string; role: string }>>([]);

  // Landing page renders full-bleed public site without console chrome
  if (pathname === "/landing") {
    return <>{children}</>;
  }

  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setExploreOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setExploreOpen(false);
        setWsOpen(false);
        setMoreOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {
    fetch(`/api/v2/anomaly_alerts?workspace_token=${activeWorkspace}`)
      .then((r) => r.json())
      .then((d: { anomaly_alerts?: Array<{ status: string }> }) => {
        const open = (d.anomaly_alerts ?? []).filter((a) => a.status === "open").length;
        setOpenAnomalyCount(open);
      })
      .catch(() => {});
  }, [activeWorkspace, pathname]);

  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {
    fetch("/api/auth")
      .then((r) => r.json())
      .then((d: { current_user?: { token: string; name: string; email: string; role: string }; users?: Array<{ token: string; name: string; email: string; role: string }> }) => {
        if (d.current_user) setCurrentUser(d.current_user);
        if (d.users) setAllUsers(d.users);
      })
      .catch(() => {});
  }, [pathname]);

  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {
    if (!exploreOpen) return;
    fetch(`/api/explore?workspace_token=${activeWorkspace}&q=${encodeURIComponent(exploreQuery)}`)
      .then((r) => r.json())
      .then((d: { items?: ExploreItem[] }) => setExploreItems(d.items ?? []))
      .catch(() => {});
  }, [exploreOpen, exploreQuery, activeWorkspace]);

  const currentWs = workspaces.find((w) => w.token === activeWorkspace) ?? workspaces[0];

  const createWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    const res = await fetch("/api/v2/workspaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newWsName.trim() }),
    });
    if (res.ok) {
      const created = (await res.json()) as { token: string };
      await refreshWorkspaces();
      setActiveWorkspace(created.token);
      setNewWsName("");
      setWsOpen(false);
    }
  };

  const navLinks = [
    { label: "Agent", href: "/agent", active: pathname.startsWith("/agent") },
    { label: "Overview", href: "/", active: pathname === "/" },
    { label: "Reporting", href: "/reporting", active: pathname.startsWith("/reporting") },
    { label: "Tokenomics", href: "/tokenomics", active: pathname.startsWith("/tokenomics") },
    { label: "Active Resources", href: "/active-resources", active: pathname.startsWith("/active-resources") },
    { label: "Kubernetes", href: "/kubernetes", active: pathname.startsWith("/kubernetes") },
    { label: "Financial Planning", href: "/financial-planning", active: pathname.startsWith("/financial-planning") },
  ];

  const moreActive =
    pathname.startsWith("/recommendations") ||
    pathname.startsWith("/issues") ||
    pathname.startsWith("/instances") ||
    pathname.startsWith("/settings") ||
    pathname.startsWith("/api-docs");

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top navigation */}
      <header className="sticky top-0 z-40 h-14 bg-white border-b border-[#e4e5ea] px-4 lg:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-5 min-w-0">
          {/* Logo + Workspace Selector */}
          <div className="relative flex items-center gap-2.5 shrink-0">
            <Link href="/" className="flex items-center gap-2" title="Northstar Overview">
              <NorthstarLogo className="w-6 h-6" />
              <span className="text-[15px] font-bold tracking-tight text-[#0B1F3A]">Northstar</span>
            </Link>
            <button
              onClick={() => {
                setWsOpen((v) => !v);
                setMoreOpen(false);
              }}
              className="flex items-center gap-1.5 text-[13px] font-semibold text-[#111827] hover:bg-gray-100 px-2 py-1 rounded-md transition"
            >
              <span className="truncate max-w-[140px]">{currentWs?.name || "Acme Software"}</span>
              <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
            </button>

            {wsOpen && (
              <div className="absolute left-0 top-10 w-64 bg-white border border-[#e4e5ea] rounded-lg shadow-lg p-2 z-50">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 px-2 py-1">
                  Workspaces
                </div>
                {workspaces.map((ws) => (
                  <button
                    key={ws.token}
                    onClick={() => {
                      setActiveWorkspace(ws.token);
                      setWsOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-md text-[13px] flex items-center justify-between ${
                      ws.token === activeWorkspace
                        ? "bg-[#f5f3ff] text-[#6256ff] font-medium"
                        : "hover:bg-gray-50 text-gray-700"
                    }`}
                  >
                    <span>{ws.name}</span>
                    <span className="text-[11px] text-gray-400">{ws.currency}</span>
                  </button>
                ))}
                <form onSubmit={createWorkspace} className="mt-2 pt-2 border-t border-gray-100 flex gap-1.5">
                  <input
                    value={newWsName}
                    onChange={(e) => setNewWsName(e.target.value)}
                    placeholder="New workspace..."
                    className="flex-1 text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none focus:border-[#7b57ff]"
                  />
                  <button
                    type="submit"
                    className="px-2 py-1 bg-[#7b57ff] text-white rounded text-xs font-medium hover:bg-[#6256ff]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* Primary Nav */}
          <nav className="hidden xl:flex items-center gap-1 h-14">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`h-full inline-flex items-center px-2.5 text-[13px] font-medium border-b-2 transition ${
                  item.active
                    ? "border-[#7b57ff] text-[#111827]"
                    : "border-transparent text-gray-600 hover:text-gray-900"
                }`}
              >
                {item.label}
              </Link>
            ))}

            {/* More Dropdown */}
            <div className="relative h-full flex items-center">
              <button
                onClick={() => {
                  setMoreOpen((v) => !v);
                  setWsOpen(false);
                }}
                className={`h-full inline-flex items-center gap-1 px-2.5 text-[13px] font-medium border-b-2 transition ${
                  moreActive
                    ? "border-[#7b57ff] text-[#111827]"
                    : "border-transparent text-gray-600 hover:text-gray-900"
                }`}
              >
                More <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {moreOpen && (
                <div
                  onMouseLeave={() => setMoreOpen(false)}
                  className="absolute left-0 top-13 w-72 bg-white border border-[#e4e5ea] rounded-lg shadow-xl p-1.5 z-50"
                >
                  <Link
                    href="/recommendations"
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] hover:bg-[#f5f3ff] text-gray-800"
                  >
                    <Sparkles className="w-4 h-4 text-[#7b57ff]" />
                    <div>
                      <div className="font-medium">Recommendations (Autopilot)</div>
                      <div className="text-[11px] text-gray-500">Rightsizing & waste savings</div>
                    </div>
                  </Link>
                  <Link
                    href="/issues"
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] hover:bg-[#f5f3ff] text-gray-800"
                  >
                    <Bell className="w-4 h-4 text-rose-500" />
                    <div>
                      <div className="font-medium">Issues, Anomalies & Network Flow</div>
                      <div className="text-[11px] text-gray-500">Spend spikes & alert triggers</div>
                    </div>
                  </Link>
                  <Link
                    href="/instances"
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] hover:bg-[#f5f3ff] text-gray-800"
                  >
                    <Server className="w-4 h-4 text-emerald-600" />
                    <div>
                      <div className="font-medium">Instance Pricing Explorer</div>
                      <div className="text-[11px] text-gray-500">EC2, RDS, Azure, and GCP</div>
                    </div>
                  </Link>
                  <div className="my-1 border-t border-gray-100" />
                  <Link
                    href="/settings?tab=virtual-tags"
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] hover:bg-gray-50 text-gray-800"
                  >
                    <Tags className="w-4 h-4 text-indigo-600" />
                    <span>Virtual Tags & Cost Allocation</span>
                  </Link>
                  <Link
                    href="/settings?tab=integrations"
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] hover:bg-gray-50 text-gray-800"
                  >
                    <Plus className="w-4 h-4 text-amber-600" />
                    <span>Integrations & CSV/CUR Ingestion</span>
                  </Link>
                  <Link
                    href="/settings?tab=msp"
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] hover:bg-gray-50 text-gray-800"
                  >
                    <ShieldCheck className="w-4 h-4 text-teal-600" />
                    <span>MSP Invoicing, Teams & Governance</span>
                  </Link>
                  <div className="my-1 border-t border-gray-100" />
                  <Link
                    href="/api-docs"
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] hover:bg-gray-50 text-gray-800"
                  >
                    <Code2 className="w-4 h-4 text-gray-600" />
                    <span>V2 API Explorer (262 Operations)</span>
                  </Link>
                  <Link
                    href="/landing"
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] hover:bg-gray-50 text-gray-800"
                  >
                    <ExternalLink className="w-4 h-4 text-gray-600" />
                    <span>Northstar product site</span>
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </div>

        {/* Right Controls: Explore Ctrl+K, Bell, Exports, Docs, Avatar */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setExploreOpen(true)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#e4e5ea] bg-[#f9fafb] hover:bg-gray-100 text-[12px] text-gray-500 transition"
          >
            <Compass className="w-3.5 h-3.5 text-[#7b57ff]" />
            <span className="hidden sm:inline">Explore...</span>
            <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-semibold bg-white border border-gray-200 rounded text-gray-500">
              Ctrl K
            </kbd>
          </button>

          <Link
            href="/issues"
            title="Open Anomaly Alerts"
            className="relative p-2 rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-800"
          >
            <Bell className="w-4 h-4" />
            {openAnomalyCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                {openAnomalyCount}
              </span>
            )}
          </Link>

          <a
            href={`/api/v2/costs?workspace_token=${activeWorkspace}&format=csv`}
            title="Export Workspace Costs CSV"
            className="p-2 rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-800"
          >
            <Download className="w-4 h-4" />
          </a>

          <Link
            href="/api-docs"
            title="V2 OpenAPI Explorer"
            className="p-2 rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-800"
          >
            <BookOpen className="w-4 h-4" />
          </Link>

          <Link
            href="/settings"
            title="Workspace Settings & Governance"
            className="p-2 rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-800"
          >
            <HelpCircle className="w-4 h-4" />
          </Link>

          <div className="relative">
            <button
              onClick={() => {
                setUserMenuOpen((v) => !v);
                setWsOpen(false);
                setMoreOpen(false);
              }}
              title={`${currentUser?.name || "Devon Brooks"} (${currentUser?.role || "Owner"})`}
              className="w-7 h-7 rounded-full bg-[#e0e7ff] text-[#4f46e5] text-xs font-bold flex items-center justify-center border border-indigo-200 hover:ring-2 hover:ring-[#7b57ff]/30"
            >
              {(currentUser?.name || "D").slice(0, 1).toUpperCase()}
            </button>
            {userMenuOpen && (
              <div className="absolute right-0 top-10 w-64 bg-white border border-[#e4e5ea] rounded-lg shadow-xl p-2 z-50 text-xs">
                <div className="px-2.5 py-1.5 border-b border-gray-100">
                  <div className="font-semibold text-gray-900">{currentUser?.name || "Devon Brooks"}</div>
                  <div className="text-[11px] text-gray-500">{currentUser?.role || "Owner"} • {currentUser?.email}</div>
                </div>
                <div className="text-[10px] font-semibold uppercase text-gray-400 px-2.5 pt-2 pb-1">
                  Switch Session / RBAC Role
                </div>
                {allUsers.map((u) => (
                  <button
                    key={u.token}
                    onClick={async () => {
                      const res = await fetch("/api/auth", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ user_token: u.token }),
                      });
                      if (res.ok) {
                        const d = await res.json();
                        setCurrentUser(d.current_user);
                        setUserMenuOpen(false);
                      }
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded flex items-center justify-between ${
                      currentUser?.token === u.token ? "bg-[#f5f3ff] text-[#6256ff] font-semibold" : "hover:bg-gray-50 text-gray-700"
                    }`}
                  >
                    <span>{u.name}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">{u.role}</span>
                  </button>
                ))}
                <button
                  onClick={async () => {
                    const res = await fetch("/api/auth", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ email: "viewer@acme-software.io", name: "Alex Viewer", role: "Viewer" }),
                    });
                    if (res.ok) {
                      const d = await res.json();
                      setCurrentUser(d.current_user);
                      setUserMenuOpen(false);
                    }
                  }}
                  className="w-full text-left px-2.5 py-1.5 mt-1 border-t border-gray-100 text-[#6256ff] hover:bg-[#f5f3ff] rounded"
                >
                  + Sign in as Read-Only Viewer
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Secondary mobile/tablet nav */}
      <div className="xl:hidden bg-white border-b border-[#e4e5ea] px-4 py-1.5 flex items-center gap-3 overflow-x-auto text-xs">
        {navLinks.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`whitespace-nowrap px-2 py-1 rounded ${
              item.active ? "bg-[#f5f3ff] text-[#6256ff] font-semibold" : "text-gray-600"
            }`}
          >
            {item.label}
          </Link>
        ))}
        <Link href="/instances" className="whitespace-nowrap px-2 py-1 text-gray-600">
          Instances
        </Link>
        <Link href="/issues" className="whitespace-nowrap px-2 py-1 text-gray-600">
          Issues
        </Link>
        <Link href="/settings" className="whitespace-nowrap px-2 py-1 text-gray-600">
          Settings
        </Link>
      </div>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Ctrl+K Explore Command Palette */}
      {exploreOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[1px] flex items-start justify-center pt-20 px-4"
          onClick={() => setExploreOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-white rounded-xl border border-[#e4e5ea] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-gray-100">
              <Search className="w-4 h-4 text-[#7b57ff]" />
              <input
                autoFocus
                value={exploreQuery}
                onChange={(e) => setExploreQuery(e.target.value)}
                placeholder="Search Cost Reports, Dashboards, Canvases, Virtual Tags, or Pages..."
                className="flex-1 text-sm focus:outline-none"
              />
              <button
                onClick={() => setExploreOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-gray-50 p-1.5">
              {exploreItems.map((item, idx) => (
                <button
                  key={`${item.href}-${idx}`}
                  onClick={() => {
                    setExploreOpen(false);
                    router.push(item.href);
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-[#f5f3ff] flex items-center justify-between gap-3 transition"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-gray-900 truncate">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-gray-500 truncate font-mono-code">
                      {item.subtitle}
                    </div>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded bg-gray-100 text-gray-600 text-[11px] font-medium">
                    {item.kind}
                  </span>
                </button>
              ))}
              {exploreItems.length === 0 && (
                <div className="p-6 text-center text-xs text-gray-400">
                  No matching resources in this workspace.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
