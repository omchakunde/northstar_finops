import { jsonOk } from "@/lib/domain-helpers";
import { ensureSeeded } from "@/lib/seed";

export async function GET() {
  ensureSeeded();
  return jsonOk({ status: "ok", service: "northstar-v2-replica", version: "2.0.0" });
}
