import type { HomeState, ProposalOperation } from "@/lib/domain/schemas";
import { buildPlanRequest } from "./schemas";

export type PlanRequestFailure = {
  ok: false;
  status: number;
  message: string;
};

export type PlanRequestResult =
  | { ok: true; data: unknown }
  | PlanRequestFailure;

const fallback = "AI planning is unavailable. You can continue planning manually.";

export async function requestPlan(
  state: HomeState,
  operation: ProposalOperation,
  userInput = "",
): Promise<PlanRequestResult> {
  let body: unknown;
  try {
    body = buildPlanRequest(state, operation, userInput);
  } catch (cause) {
    return {
      ok: false,
      status: 0,
      message: cause instanceof Error ? cause.message : fallback,
    };
  }

  try {
    const response = await fetch("/api/ai/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const message = data && typeof data === "object" && "error" in data
        ? String((data as { error?: unknown }).error)
        : fallback;
      return { ok: false, status: response.status, message };
    }
    return { ok: true, data };
  } catch (cause) {
    const timedOut = cause instanceof DOMException && cause.name === "TimeoutError";
    return {
      ok: false,
      status: timedOut ? 504 : 0,
      message: timedOut
        ? "AI planning timed out. Your plan has not changed. Try again or plan manually."
        : "Could not reach AI planning. Your plan has not changed. Try again or plan manually.",
    };
  }
}
