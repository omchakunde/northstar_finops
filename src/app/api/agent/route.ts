import { NextRequest } from "next/server";
import { queryOptionalExternalLlm } from "@/lib/cloud-sync";
import { genToken, getDb } from "@/lib/db";
import { runFinOpsAgentTurn } from "@/lib/canvas-engine";
import { jsonErr, jsonOk, resolveWorkspaceToken } from "@/lib/domain-helpers";

export async function GET(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const rows = getDb()
    .prepare("SELECT * FROM agent_threads WHERE workspace_token = ? ORDER BY updated_at DESC")
    .all(ws) as Array<Record<string, unknown>>;
  return jsonOk({
    threads: rows.map((t) => ({
      ...t,
      messages: JSON.parse((t.messages_json as string) || "[]"),
    })),
  });
}

export async function POST(req: NextRequest) {
  const ws = resolveWorkspaceToken(req.url);
  const body = (await req.json()) as { thread_token?: string; message?: string };
  if (!body.message?.trim()) return jsonErr("Message is required");

  const db = getDb();
  const now = new Date().toISOString();
  const result = runFinOpsAgentTurn(ws, body.message.trim());

  // Optionally enhance narrative with user's configured OpenAI / Anthropic API key
  if (!result.createdResource) {
    const llmReply = await queryOptionalExternalLlm(body.message.trim(), result.reply);
    if (llmReply) {
      result.reply = `${llmReply}\n\n---\n*Grounded in live workspace SQLite telemetry.*`;
    }
  }

  let threadToken = body.thread_token;
  let messages: Array<Record<string, unknown>> = [];

  if (threadToken) {
    const existing = db
      .prepare("SELECT * FROM agent_threads WHERE token = ?")
      .get(threadToken) as Record<string, unknown> | undefined;
    if (existing) {
      messages = JSON.parse((existing.messages_json as string) || "[]");
    } else {
      threadToken = undefined;
    }
  }

  messages.push({ role: "user", content: body.message.trim(), timestamp: now });
  messages.push({
    role: "assistant",
    content: result.reply,
    createdResource: result.createdResource,
    table: result.table,
    timestamp: new Date().toISOString(),
  });

  if (!threadToken) {
    threadToken = genToken("agnt_thrd");
    db.prepare(
      `INSERT INTO agent_threads (token, workspace_token, title, messages_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(threadToken, ws, body.message.trim().slice(0, 56), JSON.stringify(messages), now, now);
  } else {
    db.prepare("UPDATE agent_threads SET messages_json = ?, updated_at = ? WHERE token = ?").run(
      JSON.stringify(messages),
      now,
      threadToken
    );
  }

  return jsonOk({
    thread_token: threadToken,
    messages,
    latest: result,
  });
}
