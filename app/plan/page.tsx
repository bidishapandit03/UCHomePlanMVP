import type { Metadata } from "next";

import { PlanBoard } from "@/components/plan/plan-board";
import { configuredMode } from "@/lib/ai/config";

export const metadata: Metadata = {
  title: "Plan",
};

export default function PlanPage() {
  return <PlanBoard mode={configuredMode()} />;
}
