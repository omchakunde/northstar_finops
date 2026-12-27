"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Boxes,
  CheckCircle2,
  Cpu,
  PiggyBank,
  Server,
  ShieldCheck,
  Sparkles,
  Tags,
} from "lucide-react";
import { NorthstarLogo } from "@/components/NorthstarShell";

export default function NorthstarLandingPage() {
  const features = [
    {
      title: "Cost Reports & VQL",
      desc: "Slice multi-cloud spend across 58 providers with SQL-like Northstar Query Language, nested groupings, and 6-month forecasts.",
      href: "/reporting",
      icon: BarChart3,
    },
    {
      title: "FinOps Agent & Canvas",
      desc: "Ask plain-language questions, generate live typed Canvas tables, and create Budgets or Reports directly from chat.",
      href: "/agent",
      icon: Bot,
    },
    {
      title: "Virtual Tagging & Chargeback",
      desc: "Reallocate untagged or shared infrastructure dynamically with VQL rules and percentage-split cost allocation.",
      href: "/settings?tab=virtual-tags",
      icon: Tags,
    },
    {
      title: "Tokenomics & Unit Costs",
      desc: "Track OpenAI, Anthropic, and Bedrock token spend by model and feature, and divide costs by business metrics.",
      href: "/tokenomics",
      icon: Cpu,
    },
    {
      title: "Kubernetes Efficiency",
      desc: "Pinpoint idle pod capacity across clusters, namespaces, and deployments alongside CPU and memory utilization.",
      href: "/kubernetes",
      icon: Boxes,
    },
    {
      title: "Autopilot & Commitments",
      desc: "Track Savings Plans & CUD coverage, model future discount scenarios, and apply rightsizing recommendations.",
      href: "/recommendations",
      icon: Sparkles,
    },
    {
      title: "Budgets, Anomalies & Egress",
      desc: "Monitor burn-rate thresholds, investigate 7-day spike anomalies, and inspect VPC cross-AZ network flow costs.",
      href: "/issues",
      icon: PiggyBank,
    },
    {
      title: "Instance Pricing Explorer",
      desc: "Compare 150 real AWS EC2 instance types, RDS, ElastiCache, Azure, and GCP specs with On-Demand & Spot pricing.",
      href: "/instances",
      icon: Server,
    },
    {
      title: "MSP Invoicing & V2 API",
      desc: "Full 262-endpoint OpenAPI V2 REST server, FOCUS/CUR CSV ingestion, billing markup rules, RBAC, and audit logs.",
      href: "/api-docs",
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* Marketing header */}
      <header className="border-b border-[#e4e5ea] bg-white/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <NorthstarLogo className="w-7 h-7" />
            <span className="font-bold text-lg tracking-tight text-[#0B1F3A]">Northstar</span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-gray-600">
            <Link href="/reporting" className="hover:text-gray-950">Cost Reporting</Link>
            <Link href="/agent" className="hover:text-gray-950">FinOps Agent</Link>
            <Link href="/instances" className="hover:text-gray-950">Instances</Link>
            <Link href="/api-docs" className="hover:text-gray-950">API V2</Link>
          </nav>
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="px-4 py-2 rounded-lg bg-[#7b57ff] hover:bg-[#6256ff] text-white text-sm font-semibold inline-flex items-center gap-1.5 shadow-sm"
            >
              Open Console <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-6 py-20 text-center space-y-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#f5f3ff] border border-indigo-200 text-[#6256ff] text-xs font-semibold">
          <CheckCircle2 className="w-3.5 h-3.5" /> Multi-Cloud FinOps & AI Cost Governance
        </div>
        <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight text-gray-950 max-w-4xl mx-auto leading-[1.08]">
          The Cloud Cost Platform Built for{" "}
          <span className="text-[#7b57ff]">Engineering & Finance</span>
        </h1>
        <p className="text-base md:text-lg text-gray-600 max-w-2xl mx-auto">
          Connect AWS, Azure, GCP, Kubernetes, Snowflake, Datadog, and LLM APIs in one SQLite-backed FinOps command center with real VQL filtering, Virtual Tags, Canvas, and V2 APIs.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href="/"
            className="px-6 py-3 rounded-lg bg-[#7b57ff] hover:bg-[#6256ff] text-white font-semibold text-sm inline-flex items-center gap-2 shadow-md"
          >
            Launch Northstar Console <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/instances"
            className="px-6 py-3 rounded-lg border border-[#e4e5ea] bg-[#f9fafb] hover:bg-gray-100 text-gray-800 font-semibold text-sm"
          >
            Explore instance pricing
          </Link>
        </div>
      </section>

      {/* Feature Grid */}
      <section className="bg-[#f9fafb] border-t border-[#e4e5ea] py-16">
        <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map((f) => (
            <Link
              key={f.title}
              href={f.href}
              className="bg-white border border-[#e4e5ea] hover:border-[#7b57ff] rounded-xl p-6 space-y-3 transition shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
              <div className="w-10 h-10 rounded-lg bg-[#f5f3ff] text-[#7b57ff] flex items-center justify-center">
                <f.icon className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-gray-900">{f.title}</h2>
              <p className="text-xs text-gray-600 leading-relaxed">{f.desc}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
