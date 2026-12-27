"use client";

import React, { useState } from "react";
import { Check } from "lucide-react";

// Chart palette sampled from Northstar console screenshots
export const NORTHSTAR_PALETTE = [
  "#64d8c0", // Mint Teal
  "#7ccdf4", // Sky Blue
  "#fbbf24", // Amber Gold
  "#10b981", // Emerald
  "#fb7185", // Coral
  "#9333ea", // Northstar Violet
  "#2f65ff", // Cobalt
  "#8b5cf6", // Indigo
];

export type ChartMode = "stacked-bar" | "grouped-bar" | "line" | "area" | "pie";

export interface TimelinePoint {
  bucket: string;
  series: Record<string, number>;
  total: number;
}

interface CostChartProps {
  timeline: TimelinePoint[];
  seriesNames: string[];
  mode?: ChartMode;
  displayUnit?: "$" | "%";
  height?: number;
  forecast?: Array<{ date: string; amount: number }>;
}

function formatAxis(n: number, isPercent: boolean): string {
  if (isPercent) return `${Math.round(n)}%`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000).toLocaleString()}K`;
  return `$${Math.round(n)}`;
}

function formatBucketLabel(b: string): string {
  if (/^\d{4}-\d{2}$/.test(b)) {
    const [y, m] = b.split("-");
    const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${names[Number(m) - 1] || m} ${y}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(b)) {
    return b.slice(5);
  }
  return b;
}

export function CostChart({
  timeline,
  seriesNames,
  mode = "stacked-bar",
  displayUnit = "$",
  height = 290,
  forecast = [],
}: CostChartProps) {
  const [hiddenSeries, setHiddenSeries] = useState<Set<string>>(new Set());
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const activeSeries = seriesNames.filter((s) => !hiddenSeries.has(s));
  const isPercent = displayUnit === "%";

  const toggleSeries = (name: string) => {
    setHiddenSeries((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else if (next.size < seriesNames.length - 1) next.add(name);
      return next;
    });
  };

  if (timeline.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-sm text-gray-400 border border-dashed border-gray-200 rounded-lg">
        No cost records match the selected filters and date range.
      </div>
    );
  }

  // Pie / Donut mode
  if (mode === "pie") {
    const totals = activeSeries.map((name, idx) => ({
      name,
      color: NORTHSTAR_PALETTE[seriesNames.indexOf(name) % NORTHSTAR_PALETTE.length],
      value: timeline.reduce((acc, pt) => acc + (pt.series[name] ?? 0), 0),
      idx,
    }));
    const grand = totals.reduce((a, t) => a + Math.max(0, t.value), 0) || 1;
    let angle = -Math.PI / 2;
    const cx = 130;
    const cy = 120;
    const r = 95;
    const rIn = 52;

    return (
      <div>
        <div className="flex flex-wrap items-center gap-3 mb-4">
          {seriesNames.map((name, idx) => {
            const active = !hiddenSeries.has(name);
            const color = NORTHSTAR_PALETTE[idx % NORTHSTAR_PALETTE.length];
            return (
              <button
                key={name}
                onClick={() => toggleSeries(name)}
                className={`inline-flex items-center gap-1.5 text-xs transition ${
                  active ? "text-gray-700" : "text-gray-400 line-through"
                }`}
              >
                <span
                  className="w-3.5 h-3.5 rounded-full flex items-center justify-center text-white"
                  style={{ backgroundColor: active ? color : "#d1d5db" }}
                >
                  {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
                <span className="truncate max-w-[220px]">{name}</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-col md:flex-row items-center gap-8 py-2">
          <svg width={260} height={240} viewBox="0 0 260 240" className="shrink-0">
            {totals.map((slice) => {
              const v = Math.max(0, slice.value);
              const sweep = (v / grand) * Math.PI * 2;
              if (sweep <= 0.001) return null;
              const a1 = angle;
              const a2 = angle + sweep;
              angle = a2;
              const large = sweep > Math.PI ? 1 : 0;
              const x1 = cx + r * Math.cos(a1);
              const y1 = cy + r * Math.sin(a1);
              const x2 = cx + r * Math.cos(a2);
              const y2 = cy + r * Math.sin(a2);
              const ix1 = cx + rIn * Math.cos(a2);
              const iy1 = cy + rIn * Math.sin(a2);
              const ix2 = cx + rIn * Math.cos(a1);
              const iy2 = cy + rIn * Math.sin(a1);
              const d = `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${rIn} ${rIn} 0 ${large} 0 ${ix2} ${iy2} Z`;
              return <path key={slice.name} d={d} fill={slice.color} stroke="#fff" strokeWidth={1.5} />;
            })}
            <text x={cx} y={cy - 4} textAnchor="middle" className="fill-gray-400 text-[11px]">
              Total
            </text>
            <text x={cx} y={cy + 14} textAnchor="middle" className="fill-gray-900 text-sm font-bold">
              ${Math.round(grand).toLocaleString()}
            </text>
          </svg>
          <div className="flex-1 w-full space-y-2">
            {totals.map((t) => (
              <div key={t.name} className="flex items-center justify-between text-xs border-b border-gray-100 pb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                  <span className="truncate text-gray-800 font-medium">{t.name}</span>
                </div>
                <div className="shrink-0 font-mono-code text-gray-700">
                  ${t.value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (
                  {((t.value / grand) * 100).toFixed(1)}%)
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Cartesian chart layout
  const padL = 62;
  const padR = 20;
  const padT = 16;
  const padB = 34;
  const vw = 900;
  const vh = height;
  const plotW = vw - padL - padR;
  const plotH = vh - padT - padB;

  const combinedLen = timeline.length + (forecast.length > 0 ? forecast.length : 0);

  const maxVal = (() => {
    if (isPercent) return 100;
    let m = 0;
    for (const pt of timeline) {
      if (mode === "stacked-bar" || mode === "area") {
        const s = activeSeries.reduce((acc, name) => acc + Math.max(0, pt.series[name] ?? 0), 0);
        if (s > m) m = s;
      } else {
        for (const name of activeSeries) {
          const v = pt.series[name] ?? 0;
          if (v > m) m = v;
        }
      }
    }
    for (const f of forecast) {
      if (f.amount > m) m = f.amount;
    }
    return m > 0 ? m * 1.12 : 100;
  })();

  const yPos = (v: number) => padT + plotH - (Math.max(0, v) / maxVal) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => maxVal * t);

  const slotW = plotW / Math.max(1, combinedLen);
  const barW = Math.min(72, Math.max(12, slotW * 0.58));

  return (
    <div className="relative select-none">
      {/* Colored Legend Pills with Checkmarks (from ui-cost-report.png) */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-3">
        {seriesNames.map((name, idx) => {
          const active = !hiddenSeries.has(name);
          const color = NORTHSTAR_PALETTE[idx % NORTHSTAR_PALETTE.length];
          return (
            <button
              key={name}
              onClick={() => toggleSeries(name)}
              className={`inline-flex items-center gap-1.5 text-xs transition ${
                active ? "text-gray-700 hover:text-gray-950" : "text-gray-400 line-through"
              }`}
            >
              <span
                className="w-3.5 h-3.5 rounded-full flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: active ? color : "#d1d5db" }}
              >
                {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </span>
              <span className="truncate max-w-[260px]">{name}</span>
            </button>
          );
        })}
      </div>

      <svg
        viewBox={`0 0 ${vw} ${vh}`}
        className="w-full overflow-visible"
        style={{ height: `${height}px` }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Horizontal Gridlines */}
        {ticks.map((t, i) => {
          const y = yPos(t);
          return (
            <g key={i}>
              <line x1={padL} x2={vw - padR} y1={y} y2={y} stroke="#eceef2" strokeWidth={1} />
              <text
                x={padL - 10}
                y={y + 4}
                textAnchor="end"
                className="fill-gray-500 text-[11px]"
              >
                {formatAxis(t, isPercent)}
              </text>
            </g>
          );
        })}

        {/* Stacked Bar */}
        {mode === "stacked-bar" &&
          timeline.map((pt, i) => {
            const x = padL + i * slotW + (slotW - barW) / 2;
            const ptSum = activeSeries.reduce((a, s) => a + Math.max(0, pt.series[s] ?? 0), 0) || 1;
            let running = 0;
            return (
              <g key={pt.bucket} onMouseEnter={() => setHoverIdx(i)}>
                {activeSeries.map((name) => {
                  const raw = Math.max(0, pt.series[name] ?? 0);
                  const val = isPercent ? (raw / ptSum) * 100 : raw;
                  const yTop = yPos(running + val);
                  const yBot = yPos(running);
                  running += val;
                  const color = NORTHSTAR_PALETTE[seriesNames.indexOf(name) % NORTHSTAR_PALETTE.length];
                  return (
                    <rect
                      key={name}
                      x={x}
                      y={yTop}
                      width={barW}
                      height={Math.max(0, yBot - yTop)}
                      fill={color}
                      rx={1}
                    />
                  );
                })}
                <text
                  x={x + barW / 2}
                  y={vh - 10}
                  textAnchor="middle"
                  className="fill-gray-500 text-[11px]"
                >
                  {timeline.length <= 14 || i % Math.ceil(timeline.length / 8) === 0
                    ? formatBucketLabel(pt.bucket)
                    : ""}
                </text>
              </g>
            );
          })}

        {/* Grouped Bar */}
        {mode === "grouped-bar" &&
          timeline.map((pt, i) => {
            const groupX = padL + i * slotW + (slotW - barW) / 2;
            const subW = barW / Math.max(1, activeSeries.length);
            return (
              <g key={pt.bucket} onMouseEnter={() => setHoverIdx(i)}>
                {activeSeries.map((name, sIdx) => {
                  const val = Math.max(0, pt.series[name] ?? 0);
                  const yTop = yPos(val);
                  const yBot = yPos(0);
                  const color = NORTHSTAR_PALETTE[seriesNames.indexOf(name) % NORTHSTAR_PALETTE.length];
                  return (
                    <rect
                      key={name}
                      x={groupX + sIdx * subW}
                      y={yTop}
                      width={Math.max(2, subW - 1)}
                      height={Math.max(0, yBot - yTop)}
                      fill={color}
                      rx={1}
                    />
                  );
                })}
                <text
                  x={groupX + barW / 2}
                  y={vh - 10}
                  textAnchor="middle"
                  className="fill-gray-500 text-[11px]"
                >
                  {timeline.length <= 14 || i % Math.ceil(timeline.length / 8) === 0
                    ? formatBucketLabel(pt.bucket)
                    : ""}
                </text>
              </g>
            );
          })}

        {/* Line or Area */}
        {(mode === "line" || mode === "area") && (
          <g>
            {activeSeries.map((name) => {
              const color = NORTHSTAR_PALETTE[seriesNames.indexOf(name) % NORTHSTAR_PALETTE.length];
              const coords = timeline.map((pt, i) => {
                const x = padL + i * slotW + slotW / 2;
                const val = Math.max(0, pt.series[name] ?? 0);
                return { x, y: yPos(val) };
              });
              if (coords.length === 0) return null;
              const dLine = coords.map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x} ${c.y}`).join(" ");
              const dArea = `${dLine} L ${coords[coords.length - 1].x} ${yPos(0)} L ${coords[0].x} ${yPos(0)} Z`;
              return (
                <g key={name}>
                  {mode === "area" && <path d={dArea} fill={color} opacity={0.22} />}
                  <path d={dLine} fill="none" stroke={color} strokeWidth={2.5} />
                  {coords.map((c, idx) => (
                    <circle
                      key={idx}
                      cx={c.x}
                      cy={c.y}
                      r={hoverIdx === idx ? 5 : 3}
                      fill={color}
                      stroke="#fff"
                      strokeWidth={1.5}
                      onMouseEnter={() => setHoverIdx(idx)}
                    />
                  ))}
                </g>
              );
            })}
            {timeline.map((pt, i) => (
              <text
                key={pt.bucket}
                x={padL + i * slotW + slotW / 2}
                y={vh - 10}
                textAnchor="middle"
                className="fill-gray-500 text-[11px]"
              >
                {timeline.length <= 14 || i % Math.ceil(timeline.length / 8) === 0
                  ? formatBucketLabel(pt.bucket)
                  : ""}
              </text>
            ))}
          </g>
        )}

        {/* Forecast Bars (when provided) */}
        {forecast.length > 0 &&
          forecast.map((f, fIdx) => {
            const idx = timeline.length + fIdx;
            const x = padL + idx * slotW + (slotW - barW) / 2;
            const yTop = yPos(f.amount);
            const yBot = yPos(0);
            return (
              <g key={f.date}>
                <rect
                  x={x}
                  y={yTop}
                  width={barW}
                  height={Math.max(0, yBot - yTop)}
                  fill="#c4b5fd"
                  stroke="#7b57ff"
                  strokeDasharray="4 2"
                  strokeWidth={1.5}
                  rx={2}
                />
                <text x={x + barW / 2} y={vh - 10} textAnchor="middle" className="fill-[#7b57ff] text-[11px]">
                  {formatBucketLabel(f.date.slice(0, 7))}
                </text>
              </g>
            );
          })}
      </svg>

      {/* Hover Tooltip */}
      {hoverIdx !== null && timeline[hoverIdx] && (
        <div className="absolute top-10 right-4 bg-white/95 backdrop-blur border border-[#e4e5ea] rounded-lg shadow-lg p-3 text-xs min-w-[240px] z-20 pointer-events-none">
          <div className="font-semibold text-gray-900 mb-1.5 flex items-center justify-between">
            <span>{formatBucketLabel(timeline[hoverIdx].bucket)}</span>
            <span className="font-mono-code">
              ${timeline[hoverIdx].total.toLocaleString("en-US", { minimumFractionDigits: 2 })}
            </span>
          </div>
          <div className="space-y-1">
            {activeSeries.map((s) => (
              <div key={s} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: NORTHSTAR_PALETTE[seriesNames.indexOf(s) % NORTHSTAR_PALETTE.length] }}
                  />
                  <span className="truncate text-gray-600">{s}</span>
                </div>
                <span className="font-mono-code text-gray-900 shrink-0">
                  ${(timeline[hoverIdx].series[s] ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
