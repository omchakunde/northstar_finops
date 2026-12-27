import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { jsonErr } from "@/lib/domain-helpers";
import { generateInvoicePdf } from "@/lib/pdf";
import { ensureSeeded } from "@/lib/seed";

function buildInvoiceResponse(token: string) {
  ensureSeeded();
  const db = getDb();
  const inv = db.prepare("SELECT * FROM invoices WHERE token = ?").get(token) as
    | {
        token: string;
        invoice_number: string;
        account_token: string;
        account_name: string;
        billing_period_start: string;
        billing_period_end: string;
        total: number;
        status: string;
        adjustments_json: string;
      }
    | undefined;
  if (!inv) return jsonErr("Invoice not found", 404);

  const profile = db.prepare("SELECT billing_info_json FROM billing_profiles LIMIT 1").get() as
    | { billing_info_json: string }
    | undefined;
  const issuerName = profile
    ? (JSON.parse(profile.billing_info_json || "{}") as { company_name?: string }).company_name
    : undefined;

  const pdfBuffer = generateInvoicePdf({
    invoiceNumber: inv.invoice_number,
    accountName: inv.account_name,
    billingPeriodStart: inv.billing_period_start,
    billingPeriodEnd: inv.billing_period_end,
    status: inv.status,
    total: Number(inv.total),
    adjustments: JSON.parse(inv.adjustments_json || "[]"),
    issuerName,
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${inv.invoice_number}.pdf"`,
      "Content-Length": String(pdfBuffer.length),
    },
  });
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  return buildInvoiceResponse(token);
}

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  return buildInvoiceResponse(token);
}
