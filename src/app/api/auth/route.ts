import { NextRequest, NextResponse } from "next/server";
import { getRequestUser, signSessionToken } from "@/lib/auth";
import { getDb, logAudit } from "@/lib/db";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const currentUser = getRequestUser(req);
  const users = getDb()
    .prepare("SELECT token, name, email, role, default_dashboard_token, created_at FROM users ORDER BY created_at ASC")
    .all();
  return jsonOk({ current_user: currentUser, users, workspace_token: ws });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as { user_token?: string; email?: string; role?: string; name?: string };
  const db = getDb();

  let user: { token: string; name: string; email: string; role: string } | undefined;
  if (body.user_token) {
    user = db.prepare("SELECT token, name, email, role FROM users WHERE token = ?").get(body.user_token) as typeof user;
  } else if (body.email) {
    user = db.prepare("SELECT token, name, email, role FROM users WHERE email = ?").get(body.email) as typeof user;
  }

  if (!user && body.email) {
    const token = `usr_${Date.now().toString(16)}`;
    const now = new Date().toISOString();
    const role = ["Owner", "FinOps Manager", "Editor", "Viewer"].includes(body.role || "")
      ? body.role!
      : "Viewer";
    db.prepare(
      `INSERT INTO users (token, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)`
    ).run(token, body.name || body.email.split("@")[0], body.email, role, now);
    user = { token, name: body.name || body.email.split("@")[0], email: body.email, role };
  }

  if (!user) return jsonErr("User not found", 404);

  logAudit(ws, "login", "User", user.token, `Signed in as ${user.name} (${user.role})`, {}, user.email);
  const res = NextResponse.json({ current_user: user });
  res.cookies.set("northstar_session", signSessionToken(user.token), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ logged_out: true });
  res.cookies.delete("northstar_session");
  return res;
}
