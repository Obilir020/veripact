import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";

export const metadata: Metadata = {
  title: "VeriPact ($VPACT) — AI-Verified Onchain Escrow & Real Yield Protocol",
  description:
    "Trustless milestone escrow powered by EIP-712 AI deliverable verification, decentralized $VPACT juror arbitration, and multi-asset Real Yield on Base & Arbitrum.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
