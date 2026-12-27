import type { Metadata } from "next";
import "./globals.css";
import { WorkspaceProvider } from "@/components/WorkspaceContext";
import { NorthstarShell } from "@/components/NorthstarShell";

export const metadata: Metadata = {
  title: "Northstar | Cloud Cost Management & FinOps Platform",
  description:
    "Full-stack multi-cloud FinOps, Cost Reporting, Virtual Tagging, Tokenomics, Kubernetes Efficiency, and Instance Pricing platform.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f9fafb] text-[#111827] antialiased">
        <WorkspaceProvider>
          <NorthstarShell>{children}</NorthstarShell>
        </WorkspaceProvider>
      </body>
    </html>
  );
}
