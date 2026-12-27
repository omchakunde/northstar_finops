import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { getDb } from "./db";
import { ensureSeeded } from "./seed";

export type RbacRole = "Owner" | "FinOps Manager" | "Editor" | "Viewer";

export interface SessionUser {
  token: string;
  name: string;
  email: string;
  role: RbacRole;
  default_dashboard_token: string | null;
}

const SESSION_SECRET = "northstar-local-session-signing-key-2026";

export function signSessionToken(userToken: string): string {
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(userToken)
    .digest("hex")
    .slice(0, 24);
  return `${userToken}.${sig}`;
}

export function verifySessionCookie(cookieVal?: string | null): string | null {
  if (!cookieVal) return null;
  const idx = cookieVal.lastIndexOf(".");
  if (idx <= 0) return null;
  const userToken = cookieVal.slice(0, idx);
  const expected = signSessionToken(userToken);
  if (cookieVal === expected) return userToken;
  return null;
}

export function getRequestUser(req?: NextRequest | Request): SessionUser {
  ensureSeeded();
  const db = getDb();

  let userToken: string | null = null;
  if (req && "cookies" in req && typeof req.cookies?.get === "function") {
    userToken = verifySessionCookie(req.cookies.get("northstar_session")?.value);
  } else if (req) {
    const cookieHdr = req.headers.get("cookie") || "";
    const m = cookieHdr.match(/northstar_session=([^;]+)/);
    if (m) userToken = verifySessionCookie(decodeURIComponent(m[1]));
  }

  if (userToken) {
    const row = db
      .prepare("SELECT token, name, email, role, default_dashboard_token FROM users WHERE token = ?")
      .get(userToken) as SessionUser | undefined;
    if (row) return row;
  }

  // Fallback to default workspace Owner for seamless local desktop operation
  const fallback = db
    .prepare("SELECT token, name, email, role, default_dashboard_token FROM users ORDER BY created_at ASC LIMIT 1")
    .get() as unknown as SessionUser;
  return fallback;
}

const ROLE_WEIGHT: Record<string, number> = {
  Viewer: 1,
  Editor: 2,
  "FinOps Manager": 3,
  Owner: 4,
};

export function hasRole(user: SessionUser, minimumRole: RbacRole): boolean {
  return (ROLE_WEIGHT[user.role] ?? 1) >= (ROLE_WEIGHT[minimumRole] ?? 4);
}
