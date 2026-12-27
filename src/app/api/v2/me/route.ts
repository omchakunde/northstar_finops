import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { jsonOk } from "@/lib/domain-helpers";
import { ensureSeeded } from "@/lib/seed";

export async function GET() {
  ensureSeeded();
  const db = getDb();
  const me = db.prepare("SELECT * FROM users ORDER BY created_at ASC LIMIT 1").get();
  const workspaces = db.prepare("SELECT * FROM workspaces ORDER BY created_at ASC").all();
  return jsonOk({ ...(me as object), workspaces });
}

export async function PUT(req: NextRequest) {
  ensureSeeded();
  const body = (await req.json()) as { default_dashboard_token?: string | null; name?: string };
  const db = getDb();
  const me = db.prepare("SELECT token FROM users ORDER BY created_at ASC LIMIT 1").get() as { token: string };
  if (body.default_dashboard_token !== undefined) {
    db.prepare("UPDATE users SET default_dashboard_token = ? WHERE token = ?").run(
      body.default_dashboard_token,
      me.token
    );
  }
  if (body.name) {
    db.prepare("UPDATE users SET name = ? WHERE token = ?").run(body.name, me.token);
  }
  return jsonOk(db.prepare("SELECT * FROM users WHERE token = ?").get(me.token));
}
