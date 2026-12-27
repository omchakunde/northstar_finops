export interface InvoicePdfInput {
  invoiceNumber: string;
  accountName: string;
  billingPeriodStart: string;
  billingPeriodEnd: string;
  status: string;
  total: number;
  adjustments: Array<{ description: string; amount: number }>;
  issuerName?: string;
}

function escapePdfText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

export function generateInvoicePdf(input: InvoicePdfInput): Buffer {
  const issuer = input.issuerName || "Acme Cloud Services LLC (Northstar MSP)";
  const lines: Array<{ text: string; size: number; bold?: boolean; yOffset: number }> = [
    { text: "NORTHSTAR MSP INVOICE", size: 18, bold: true, yOffset: 750 },
    { text: `Issuer: ${issuer}`, size: 11, yOffset: 726 },
    { text: `Invoice Number: ${input.invoiceNumber}`, size: 11, bold: true, yOffset: 702 },
    { text: `Status: ${input.status.toUpperCase()}`, size: 10, yOffset: 686 },
    { text: `Billed Account: ${input.accountName}`, size: 11, yOffset: 662 },
    {
      text: `Billing Period: ${input.billingPeriodStart} to ${input.billingPeriodEnd}`,
      size: 11,
      yOffset: 644,
    },
    { text: "----------------------------------------------------------------------", size: 10, yOffset: 624 },
    { text: "Description                                                  Amount (USD)", size: 10, bold: true, yOffset: 606 },
    { text: "----------------------------------------------------------------------", size: 10, yOffset: 592 },
  ];

  let y = 572;
  const baseCost =
    input.total - input.adjustments.reduce((acc, a) => acc + Number(a.amount || 0), 0);
  lines.push({
    text: `Cloud Infrastructure & Provider Usage                      $${baseCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    size: 10,
    yOffset: y,
  });
  y -= 20;

  for (const adj of input.adjustments) {
    const desc = (adj.description || "Billing Adjustment").slice(0, 48).padEnd(52, " ");
    const amt = `$${Number(adj.amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    lines.push({ text: `${desc} ${amt}`, size: 10, yOffset: y });
    y -= 18;
  }

  lines.push({ text: "----------------------------------------------------------------------", size: 10, yOffset: y - 6 });
  lines.push({
    text: `TOTAL DUE: $${input.total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`,
    size: 13,
    bold: true,
    yOffset: y - 28,
  });
  lines.push({
    text: "Generated locally by Northstar FinOps & MSP Invoicing Engine",
    size: 9,
    yOffset: 60,
  });

  const streamCommands = lines
    .map(
      (l) =>
        `BT /${l.bold ? "F2" : "F1"} ${l.size} Tf 50 ${l.yOffset} Td (${escapePdfText(l.text)}) Tj ET`
    )
    .join("\n");

  const objects: string[] = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >> endobj",
    "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Courier >> endobj",
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >> endobj",
    `6 0 obj << /Length ${Buffer.byteLength(streamCommands, "utf8")} >> stream\n${streamCommands}\nendstream endobj`,
  ];

  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, "utf8"));
    body += obj + "\n";
  }
  const xrefOffset = Buffer.byteLength(body, "utf8");
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    body += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body, "utf8");
}
