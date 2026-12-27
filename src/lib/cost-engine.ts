import { getDb } from "./db";
import {
  applyVirtualTags,
  loadCompiledVirtualTags,
} from "./virtual-tags";
import {
  CostRowLike,
  evaluateVql,
  extractAllocationWeight,
  parseVql,
} from "./vql";

export interface CostQueryOptions {
  workspaceToken: string;
  filter?: string;
  savedFilterTokens?: string[];
  groupings?: string[];
  dateInterval?: string;
  startDate?: string | null;
  endDate?: string | null;
  dateBin?: string;
  settings?: {
    include_credits?: boolean;
    include_refunds?: boolean;
    include_discounts?: boolean;
    include_tax?: boolean;
    amortize?: boolean;
    unallocated?: boolean;
  };
  limit?: number;
  offset?: number;
}

export interface DateWindow {
  startDate: string;
  endDate: string;
  prevStartDate: string;
  prevEndDate: string;
}

const REFERENCE_TODAY = "2026-12-20";

function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function addMonths(isoDate: string, months: number): string {
  const d = new Date(isoDate + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

export function resolveDateWindow(
  dateInterval?: string | null,
  startDate?: string | null,
  endDate?: string | null,
  referenceToday = REFERENCE_TODAY
): DateWindow {
  let start = startDate ? startDate.slice(0, 10) : "";
  let end = endDate ? endDate.slice(0, 10) : "";

  if (!start || !end) {
    const today = referenceToday;
    switch (dateInterval) {
      case "last_7_days":
        end = today;
        start = addDays(today, -6);
        break;
      case "last_14_days":
        end = today;
        start = addDays(today, -13);
        break;
      case "last_30_days":
        end = today;
        start = addDays(today, -29);
        break;
      case "this_month":
        end = today;
        start = today.slice(0, 8) + "01";
        break;
      case "last_month": {
        const firstThis = today.slice(0, 8) + "01";
        end = addDays(firstThis, -1);
        start = end.slice(0, 8) + "01";
        break;
      }
      case "last_6_months":
        end = today;
        start = addMonths(today.slice(0, 8) + "01", -5);
        break;
      case "last_12_months":
        end = today;
        start = addMonths(today.slice(0, 8) + "01", -11);
        break;
      case "year_to_date":
        end = today;
        start = today.slice(0, 5) + "01-01";
        break;
      case "last_3_months":
      default:
        end = today;
        start = addMonths(today.slice(0, 8) + "01", -2);
        break;
    }
  }

  const startMs = new Date(start + "T00:00:00Z").getTime();
  const endMs = new Date(end + "T00:00:00Z").getTime();
  const spanDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
  const prevEnd = addDays(start, -1);
  const prevStart = addDays(prevEnd, -(spanDays - 1));

  return {
    startDate: start,
    endDate: end,
    prevStartDate: prevStart,
    prevEndDate: prevEnd,
  };
}

export function getDateBucket(accruedAt: string, dateBin: string): string {
  const d = accruedAt.slice(0, 10);
  if (dateBin === "cumulative") return "Total";
  if (dateBin === "month") return d.slice(0, 7);
  if (dateBin === "week") {
    const dt = new Date(d + "T00:00:00Z");
    const day = dt.getUTCDay();
    const diff = (day + 6) % 7; // Monday start
    dt.setUTCDate(dt.getUTCDate() - diff);
    return dt.toISOString().slice(0, 10);
  }
  return d;
}

function getGroupValue(
  row: {
    provider: string;
    service: string;
    account_id: string;
    billing_account_id: string;
    region: string;
    resource_id: string;
    cost_category: string;
    cost_subcategory: string;
    charge_type: string;
    usage_unit: string;
    effectiveTags: Record<string, string>;
  },
  dim: string
): string {
  if (dim.startsWith("tag:")) {
    const key = dim.slice(4);
    return row.effectiveTags[key] ?? "(Untagged)";
  }
  switch (dim) {
    case "provider":
      return row.provider;
    case "service":
      return row.service;
    case "account":
    case "account_id":
      return row.account_id;
    case "billing_account":
    case "billing_account_id":
    case "provider_account_id":
      return row.billing_account_id;
    case "region":
      return row.region;
    case "resource":
    case "resource_id":
      return row.resource_id;
    case "category":
    case "cost_category":
      return row.cost_category;
    case "subcategory":
    case "cost_subcategory":
      return row.cost_subcategory;
    case "charge_type":
      return row.charge_type;
    case "usage_unit":
      return row.usage_unit;
    case "tagged":
      return Object.keys(row.effectiveTags).length > 0 ? "Tagged" : "Untagged";
    default:
      return row.effectiveTags[dim] ?? row.service;
  }
}

export interface CostSeriesPoint {
  bucket: string;
  series: Record<string, number>;
  total: number;
}

export interface CostBreakdownRow {
  key: string;
  dimensions: Record<string, string>;
  accruedCost: number;
  previousCost: number;
  changePct: number | null;
  sharePct: number;
  usageAmount: number;
  usageUnit: string;
  byBucket: Record<string, number>;
}

export interface CostQueryResult {
  window: DateWindow;
  dateBin: string;
  totalCost: number;
  previousTotalCost: number;
  changePct: number | null;
  buckets: string[];
  seriesNames: string[];
  timeline: CostSeriesPoint[];
  breakdown: CostBreakdownRow[];
  rawCosts: Array<{
    accrued_at: string;
    amount: string;
    currency: string;
    usage: { amount: number; unit: string };
    provider: string;
    billing_account_id: string;
    account_id: string;
    service: string;
    region: string;
    resource_id: string;
    resource_name: string;
    tags: string[];
    cost_category: string;
    cost_subcategory: string;
    charge_type: string;
    tagged: boolean;
    usage_unit: string;
  }>;
}

export function queryCosts(opts: CostQueryOptions): CostQueryResult {
  const db = getDb();
  const dateBin = opts.dateBin || "month";
  const groupings = (opts.groupings ?? ["provider", "service"]).filter(Boolean);
  const window = resolveDateWindow(
    opts.dateInterval,
    opts.startDate,
    opts.endDate
  );

  // Resolve combined VQL from report filter + savedFilterTokens
  const filterParts: string[] = [];
  if (opts.filter && opts.filter.trim()) {
    filterParts.push(`(${opts.filter.trim()})`);
  }
  if (opts.savedFilterTokens && opts.savedFilterTokens.length > 0) {
    const placeholders = opts.savedFilterTokens.map(() => "?").join(",");
    const sfRows = db
      .prepare(
        `SELECT filter FROM saved_filters WHERE token IN (${placeholders})`
      )
      .all(...opts.savedFilterTokens) as Array<{ filter: string }>;
    for (const sf of sfRows) {
      if (sf.filter.trim()) filterParts.push(`(${sf.filter.trim()})`);
    }
  }
  const combinedFilter = filterParts.join(" AND ");
  const vqlAst = parseVql(combinedFilter);
  const allocWeight = extractAllocationWeight(combinedFilter);
  const virtualTags = loadCompiledVirtualTags(opts.workspaceToken);

  // Query both current and previous period in one pass
  const minDate =
    window.prevStartDate < window.startDate
      ? window.prevStartDate
      : window.startDate;
  const maxDate = window.endDate;

  const dbRows = db
    .prepare(
      `SELECT accrued_at, amount, currency, usage_amount, usage_unit, provider,
              billing_account_id, account_id, service, region, resource_id,
              resource_name, cost_category, cost_subcategory, charge_type,
              marketplace, tags_json
       FROM cost_records
       WHERE workspace_token = ? AND accrued_at >= ? AND accrued_at <= ?
       ORDER BY accrued_at ASC`
    )
    .all(opts.workspaceToken, minDate, maxDate + "T23:59:59Z") as Array<{
    accrued_at: string;
    amount: number;
    currency: string;
    usage_amount: number;
    usage_unit: string;
    provider: string;
    billing_account_id: string;
    account_id: string;
    service: string;
    region: string;
    resource_id: string;
    resource_name: string;
    cost_category: string;
    cost_subcategory: string;
    charge_type: string;
    marketplace: number;
    tags_json: string;
  }>;

  const includeCredits = opts.settings?.include_credits ?? true;
  const includeRefunds = opts.settings?.include_refunds ?? true;
  const includeDiscounts = opts.settings?.include_discounts ?? true;
  const includeTax = opts.settings?.include_tax ?? true;

  let totalCost = 0;
  let previousTotalCost = 0;
  const bucketSet = new Set<string>();
  const breakdownMap = new Map<
    string,
    {
      dimensions: Record<string, string>;
      accruedCost: number;
      previousCost: number;
      usageAmount: number;
      usageUnit: string;
      byBucket: Record<string, number>;
    }
  >();
  const rawCosts: CostQueryResult["rawCosts"] = [];

  for (const r of dbRows) {
    const ct = r.charge_type.toLowerCase();
    if (!includeCredits && ct === "credit") continue;
    if (!includeRefunds && ct === "refund") continue;
    if (!includeDiscounts && (ct === "discount" || ct === "edpdiscount")) continue;
    if (!includeTax && ct === "tax") continue;

    const tags = JSON.parse(r.tags_json || "{}") as Record<string, string>;
    const costLike: CostRowLike = {
      ...r,
      tags,
    };

    const allocatedRows = applyVirtualTags(costLike, virtualTags);
    for (const ar of allocatedRows) {
      if (!evaluateVql(vqlAst, ar, ar.effectiveTags)) continue;

      const amt = ar.allocatedAmount * allocWeight;
      const d = ar.accrued_at.slice(0, 10);
      const inCurrent = d >= window.startDate && d <= window.endDate;
      const inPrev = d >= window.prevStartDate && d <= window.prevEndDate;
      if (!inCurrent && !inPrev) continue;

      const dims: Record<string, string> = {};
      if (groupings.length === 0) {
        dims["all"] = "All Costs";
      } else {
        for (const g of groupings) {
          dims[g] = getGroupValue(ar, g);
        }
      }
      const key =
        groupings.length === 0
          ? "All Costs"
          : groupings.map((g) => dims[g]).join(" — ");

      let entry = breakdownMap.get(key);
      if (!entry) {
        entry = {
          dimensions: dims,
          accruedCost: 0,
          previousCost: 0,
          usageAmount: 0,
          usageUnit: r.usage_unit,
          byBucket: {},
        };
        breakdownMap.set(key, entry);
      }

      if (inCurrent) {
        totalCost += amt;
        entry.accruedCost += amt;
        entry.usageAmount += r.usage_amount;
        const bucket = getDateBucket(ar.accrued_at, dateBin);
        bucketSet.add(bucket);
        entry.byBucket[bucket] = (entry.byBucket[bucket] ?? 0) + amt;

        if (rawCosts.length < (opts.limit ?? 250)) {
          rawCosts.push({
            accrued_at: ar.accrued_at,
            amount: amt.toFixed(4),
            currency: r.currency,
            usage: { amount: r.usage_amount, unit: r.usage_unit },
            provider: ar.provider,
            billing_account_id: ar.billing_account_id,
            account_id: ar.account_id,
            service: ar.service,
            region: ar.region,
            resource_id: ar.resource_id,
            resource_name: r.resource_name,
            tags: Object.entries(ar.effectiveTags).map(([k, v]) => `${k}:${v}`),
            cost_category: ar.cost_category,
            cost_subcategory: ar.cost_subcategory,
            charge_type: ar.charge_type,
            tagged: Object.keys(ar.effectiveTags).length > 0,
            usage_unit: ar.usage_unit,
          });
        }
      } else if (inPrev) {
        previousTotalCost += amt;
        entry.previousCost += amt;
      }
    }
  }

  const buckets = [...bucketSet].sort();
  const breakdown: CostBreakdownRow[] = [...breakdownMap.entries()]
    .map(([key, v]) => ({
      key,
      dimensions: v.dimensions,
      accruedCost: Number(v.accruedCost.toFixed(2)),
      previousCost: Number(v.previousCost.toFixed(2)),
      changePct:
        v.previousCost > 0.01
          ? Number(
              (((v.accruedCost - v.previousCost) / v.previousCost) * 100).toFixed(
                2
              )
            )
          : null,
      sharePct:
        totalCost > 0
          ? Number(((v.accruedCost / totalCost) * 100).toFixed(2))
          : 0,
      usageAmount: Number(v.usageAmount.toFixed(2)),
      usageUnit: v.usageUnit,
      byBucket: v.byBucket,
    }))
    .filter((r) => Math.abs(r.accruedCost) > 0.001 || Math.abs(r.previousCost) > 0.001)
    .sort((a, b) => b.accruedCost - a.accruedCost);

  // Top 5 series + "Other Costs" matching the Northstar UI!
  const top5 = breakdown.slice(0, 5);
  const rest = breakdown.slice(5);
  const seriesNames = top5.map((r) => r.key);
  if (rest.length > 0) seriesNames.push("Other Costs");

  const timeline: CostSeriesPoint[] = buckets.map((b) => {
    const series: Record<string, number> = {};
    let bucketTotal = 0;
    for (const row of top5) {
      const val = Number((row.byBucket[b] ?? 0).toFixed(2));
      series[row.key] = val;
      bucketTotal += val;
    }
    if (rest.length > 0) {
      let otherVal = 0;
      for (const row of rest) otherVal += row.byBucket[b] ?? 0;
      series["Other Costs"] = Number(otherVal.toFixed(2));
      bucketTotal += series["Other Costs"];
    }
    return {
      bucket: b,
      series,
      total: Number(bucketTotal.toFixed(2)),
    };
  });

  const changePct =
    previousTotalCost > 0.01
      ? Number(
          (((totalCost - previousTotalCost) / previousTotalCost) * 100).toFixed(2)
        )
      : null;

  return {
    window,
    dateBin,
    totalCost: Number(totalCost.toFixed(2)),
    previousTotalCost: Number(previousTotalCost.toFixed(2)),
    changePct,
    buckets,
    seriesNames,
    timeline,
    breakdown,
    rawCosts,
  };
}

export function forecastCosts(
  timeline: CostSeriesPoint[],
  horizonMonths = 6
): Array<{
  date: string;
  amount: number;
  lower_bound: number;
  upper_bound: number;
  provider: string;
  service: string;
}> {
  if (timeline.length === 0) return [];
  const totals = timeline.map((t) => t.total);
  const n = totals.length;
  // Simple linear regression + exponential smoothing trend
  let sumX = 0,
    sumY = 0,
    sumXY = 0,
    sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += totals[i];
    sumXY += i * totals[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;

  // Residual std dev for confidence band
  const residuals = totals.map((y, i) => y - (intercept + slope * i));
  const variance =
    residuals.reduce((acc, r) => acc + r * r, 0) / Math.max(1, n - 1);
  const stdDev = Math.sqrt(variance) || (totals[n - 1] * 0.06);

  const lastBucket = timeline[n - 1].bucket;
  const baseMonth =
    lastBucket.length === 7 ? lastBucket + "-01" : lastBucket.slice(0, 10);

  const results = [];
  for (let step = 1; step <= horizonMonths; step++) {
    const projected = Math.max(0, intercept + slope * (n - 1 + step));
    const margin = stdDev * (1 + step * 0.15);
    results.push({
      date: addMonths(baseMonth, step),
      amount: Number(projected.toFixed(2)),
      lower_bound: Number(Math.max(0, projected - margin).toFixed(2)),
      upper_bound: Number((projected + margin).toFixed(2)),
      provider: "all",
      service: "all",
    });
  }
  return results;
}
