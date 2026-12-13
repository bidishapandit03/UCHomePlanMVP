import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";

import { AppShell } from "@/components/shell/app-shell";
import { site } from "@/lib/site";
import { configuredMode } from "@/lib/ai/config";
import { StoreProvider } from "@/lib/store/store-provider";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: site.name,
    template: `%s · ${site.name}`,
  },
  description: `An AI household maintenance planner. ${site.disclaimer}`,
  applicationName: site.name,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const mode = configuredMode();

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-background text-foreground">
        <StoreProvider>
          <AppShell mode={mode}>{children}</AppShell>
        </StoreProvider>
      </body>
    </html>
  );
}
