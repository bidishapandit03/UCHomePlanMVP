import {
  onboardingDraftSchema,
  type OnboardingDraft,
} from "@/lib/domain/onboarding";

import { getBrowserStorage } from "./browser-storage";

export const ONBOARDING_SESSION_KEY = "uc-homeplan:onboarding:v1";

export type LoadOnboardingDraftResult = {
  draft: OnboardingDraft | null;
  status: "empty" | "loaded" | "recovered";
  message?: string;
};

export function saveOnboardingDraft(
  draft: OnboardingDraft,
  storage: Storage | null = getBrowserStorage("session"),
): boolean {
  if (!storage) return false;
  const parsed = onboardingDraftSchema.safeParse(draft);
  if (!parsed.success) return false;
  try {
    storage.setItem(ONBOARDING_SESSION_KEY, JSON.stringify(parsed.data));
    return true;
  } catch {
    return false;
  }
}

export function loadOnboardingDraft(
  storage: Storage | null = getBrowserStorage("session"),
): LoadOnboardingDraftResult {
  if (!storage) {
    return {
      draft: null,
      status: "recovered",
      message: "This tab cannot keep a draft while you review.",
    };
  }

  let raw: string | null;
  try {
    raw = storage.getItem(ONBOARDING_SESSION_KEY);
  } catch {
    return {
      draft: null,
      status: "recovered",
      message: "This tab cannot keep a draft while you review.",
    };
  }

  if (!raw) return { draft: null, status: "empty" };

  try {
    const parsed = onboardingDraftSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      return {
        draft: null,
        status: "recovered",
        message: "The previous review could not be restored.",
      };
    }
    return { draft: parsed.data, status: "loaded" };
  } catch {
    return {
      draft: null,
      status: "recovered",
      message: "The previous review could not be restored.",
    };
  }
}

export function clearOnboardingDraft(
  storage: Storage | null = getBrowserStorage("session"),
): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(ONBOARDING_SESSION_KEY);
    return true;
  } catch {
    return false;
  }
}
