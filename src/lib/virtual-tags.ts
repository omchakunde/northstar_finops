import { getDb } from "./db";
import { CostRowLike, evaluateVql, parseVql, VqlNode } from "./vql";

export interface VirtualTagRuleValue {
  token: string;
  name: string;
  display_name?: string;
  filter?: string;
  percentages?: Array<{ value: string; pct: number }>;
  date_ranges?: Array<{ start_date?: string; end_date?: string }>;
}

export interface CompiledVirtualTag {
  token: string;
  key: string;
  overridable: boolean;
  hidden: boolean;
  preferred: boolean;
  backfill_until: string;
  collapsed_tag_keys: string[];
  values: Array<VirtualTagRuleValue & { parsedFilter: VqlNode }>;
}

export function loadCompiledVirtualTags(
  workspaceToken: string
): CompiledVirtualTag[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT token, key, overridable, hidden, preferred, backfill_until, collapsed_tag_keys_json, values_json
       FROM virtual_tag_configs WHERE workspace_token = ?`
    )
    .all(workspaceToken) as Array<{
    token: string;
    key: string;
    overridable: number;
    hidden: number;
    preferred: number;
    backfill_until: string;
    collapsed_tag_keys_json: string;
    values_json: string;
  }>;

  return rows.map((r) => {
    const rawValues = JSON.parse(r.values_json) as VirtualTagRuleValue[];
    return {
      token: r.token,
      key: r.key,
      overridable: Boolean(r.overridable),
      hidden: Boolean(r.hidden),
      preferred: Boolean(r.preferred),
      backfill_until: r.backfill_until,
      collapsed_tag_keys: JSON.parse(r.collapsed_tag_keys_json) as string[],
      values: rawValues.map((v) => {
        let parsedFilter: VqlNode = { type: "TRUE" };
        try {
          parsedFilter = parseVql(v.filter);
        } catch {
          parsedFilter = { type: "TRUE" };
        }
        return { ...v, parsedFilter };
      }),
    };
  });
}

export interface AllocatedCostRow extends CostRowLike {
  effectiveTags: Record<string, string>;
  allocatedAmount: number;
}

export function applyVirtualTags(
  row: CostRowLike,
  virtualTags: CompiledVirtualTag[]
): AllocatedCostRow[] {
  // Base tags copy
  const baseTags: Record<string, string> = { ...row.tags };
  let splits: Array<{ tags: Record<string, string>; weight: number }> = [
    { tags: baseTags, weight: 1.0 },
  ];

  for (const vt of virtualTags) {
    // Collapse existing keys if specified
    for (const collapsed of vt.collapsed_tag_keys) {
      if (baseTags[collapsed] !== undefined && baseTags[vt.key] === undefined) {
        baseTags[vt.key] = baseTags[collapsed];
      }
    }

    if (!vt.overridable && baseTags[vt.key] !== undefined) {
      continue;
    }

    if (row.accrued_at.slice(0, 10) < vt.backfill_until.slice(0, 10)) {
      continue;
    }

    // First-match precedence among values
    for (const val of vt.values) {
      if (val.date_ranges && val.date_ranges.length > 0) {
        const d = row.accrued_at.slice(0, 10);
        const inRange = val.date_ranges.some(
          (dr) =>
            (!dr.start_date || d >= dr.start_date.slice(0, 10)) &&
            (!dr.end_date || d <= dr.end_date.slice(0, 10))
        );
        if (!inRange) continue;
      }

      if (!evaluateVql(val.parsedFilter, row, baseTags)) {
        continue;
      }

      if (val.percentages && val.percentages.length > 0) {
        const nextSplits: Array<{ tags: Record<string, string>; weight: number }> = [];
        for (const s of splits) {
          for (const pctRule of val.percentages) {
            nextSplits.push({
              tags: { ...s.tags, [vt.key]: pctRule.value },
              weight: s.weight * (pctRule.pct / 100),
            });
          }
        }
        splits = nextSplits;
      } else {
        for (const s of splits) {
          s.tags[vt.key] = val.display_name || val.name;
        }
      }
      break;
    }
  }

  return splits.map((s) => ({
    ...row,
    effectiveTags: s.tags,
    allocatedAmount: row.amount * s.weight,
  }));
}
