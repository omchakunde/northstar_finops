import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const db = getDb();
  const rows = db
    .prepare("SELECT DISTINCT tags_json FROM cost_records WHERE workspace_token = ? LIMIT 500")
    .all(ws) as Array<{ tags_json: string }>;

  const tagMap = new Map<string, Set<string>>();
  for (const r of rows) {
    const obj = JSON.parse(r.tags_json || "{}") as Record<string, string>;
    for (const [k, v] of Object.entries(obj)) {
      if (!tagMap.has(k)) tagMap.set(k, new Set());
      tagMap.get(k)!.add(v);
    }
  }

  const vtags = db
    .prepare("SELECT key, values_json FROM virtual_tag_configs WHERE workspace_token = ?")
    .all(ws) as Array<{ key: string; values_json: string }>;
  for (const vt of vtags) {
    if (!tagMap.has(vt.key)) tagMap.set(vt.key, new Set());
    const vals = JSON.parse(vt.values_json || "[]") as Array<{ name: string }>;
    for (const v of vals) tagMap.get(vt.key)!.add(v.name);
  }

  const tags = [...tagMap.entries()].map(([key, vals]) => ({
    key,
    values: [...vals].sort(),
    is_virtual: vtags.some((vt) => vt.key === key),
  }));

  return jsonOk({ tags });
}
