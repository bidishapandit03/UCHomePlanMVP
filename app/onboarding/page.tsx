import type { Metadata } from "next";

import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";
import { configuredMode } from "@/lib/ai/config";

export const metadata: Metadata = {
  title: "Set up",
};

export default function OnboardingPage() {
  return <OnboardingFlow mode={configuredMode()} />;
}
