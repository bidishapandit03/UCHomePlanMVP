import {
  pendingProposalsStateSchema,
  type PendingProposalsState,
} from "@/lib/domain/schemas";

import { getBrowserStorage } from "./browser-storage";

export const PROPOSALS_SESSION_KEY = "uc-homeplan:proposals:v1";

export type LoadPendingProposalsResult = {
  raw: unknown;
  status: "empty" | "loaded" | "recovered";
  available: boolean;
  message?: string;
};

export function loadPendingProposals(
  storage: Storage | null = getBrowserStorage("session"),
): LoadPendingProposalsResult {
  if (!storage) {
    return {
      raw: null,
      status: "recovered",
      available: false,
      message: "This tab is not allowing session storage",
    };
  }

  let raw: string | null;
  try {
    raw = storage.getItem(PROPOSALS_SESSION_KEY);
  } catch {
    return {
      raw: null,
      status: "recovered",
      available: false,
      message: "Session storage is unavailable",
    };
  }

  if (!raw) {
    return { raw: null, status: "empty", available: true };
  }

  try {
    return { raw: JSON.parse(raw), status: "loaded", available: true };
  } catch {
    return {
      raw: null,
      status: "recovered",
      available: true,
      message: "Pending suggestions could not be read and were discarded",
    };
  }
}

export function savePendingProposals(
  pending: PendingProposalsState,
  storage: Storage | null = getBrowserStorage("session"),
): boolean {
  if (!storage) return false;

  const parsed = pendingProposalsStateSchema.safeParse(pending);
  if (!parsed.success) return false;

  try {
    storage.setItem(PROPOSALS_SESSION_KEY, JSON.stringify(parsed.data));
    return true;
  } catch {
    return false;
  }
}

export function clearPendingProposals(
  storage: Storage | null = getBrowserStorage("session"),
): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(PROPOSALS_SESSION_KEY);
    return true;
  } catch {
    return false;
  }
}
