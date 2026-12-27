import { NextRequest } from "next/server";
import { getRequestUser, hasRole } from "@/lib/auth";
import { getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const ws = resolveWorkspaceToken(req.url);
  const user = getRequestUser(req);
  if (!hasRole(user, "FinOps Manager")) {
    return jsonErr(`Forbidden: role '${user.role}' requires FinOps Manager or Owner`, 403);
  }
  const { token } = await context.params;
  const body = (await req.json()) as { action?: "send" | "send_and_approve" | "regenerate" };
  const db = getDb();
  const inv = db.prepare("SELECT * FROM invoices WHERE token = ?").get(token) as
    | Record<string, unknown>
    | undefined;
  if (!inv) return jsonErr("Invoice not found", 404);

  const now = new Date().toISOString();
  let status = String(inv.status);
  let total = Number(inv.total);

  if (body.action === "send") status = "sent";
  else if (body.action === "send_and_approve") status = "approved";
  else if (body.action === "regenerate") {
    status = "draft";
    total = Number((total * 1.0).toFixed(2));
  }

  db.prepare("UPDATE invoices SET status = ?, total = ?, updated_at = ? WHERE token = ?").run(
    status,
    total,
    now,
    token
  );
  logAudit(ws, body.action || "update", "Invoice", token, `Executed '${body.action}' on ${inv.invoice_number}`, {}, user.email);
  return jsonOk(db.prepare("SELECT * FROM invoices WHERE token = ?").get(token));
}
