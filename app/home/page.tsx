import type { Metadata } from "next";

import { HomeDashboard } from "@/components/home/home-dashboard";
import { configuredMode } from "@/lib/ai/config";

export const metadata: Metadata = {
  title: "Home",
};

export default function HomePage() {
  return <HomeDashboard mode={configuredMode()} />;
}
