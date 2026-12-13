import { homeStateSchema, type HomeState } from "@/lib/domain/schemas";

import { getBrowserStorage } from "./browser-storage";
import {
  createEmptyHomeState,
  migrateHomeState,
} from "./migrations";

export const LOCAL_STATE_KEY = "uc-homeplan:state:v1";

export type LoadHomeStateResult = {
  state: HomeState;
  status: "empty" | "loaded" | "migrated" | "recovered";
  available: boolean;
  unreadable?: string;
  message?: string;
};

export type SaveHomeStateFailure = {
  ok: false;
  code: "unavailable" | "quota" | "invalid" | "conflict";
  message: string;
  current?: HomeState;
};

export type SaveHomeStateResult =
  | { ok: true; state: HomeState }
  | SaveHomeStateFailure;

export function loadHomeState(
  storage: Storage | null = getBrowserStorage("local"),
  now: Date = new Date(),
): LoadHomeStateResult {
  if (!storage) {
    return {
      state: createEmptyHomeState(now),
      status: "recovered",
      available: false,
      message: "This browser is not allowing local storage",
    };
  }

  let raw: string | null;
  try {
    raw = storage.getItem(LOCAL_STATE_KEY);
  } catch {
    return {
      state: createEmptyHomeState(now),
      status: "recovered",
      available: false,
      message: "This browser blocked access to saved home data",
    };
  }

  if (raw === null) {
    return {
      state: createEmptyHomeState(now),
      status: "empty",
      available: true,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      state: createEmptyHomeState(now),
      status: "recovered",
      available: true,
      unreadable: raw,
      message: "Saved home data could not be read. The original is preserved.",
    };
  }

  const migrated = migrateHomeState(parsed, { now });
  if (!migrated.ok) {
    return {
      state: createEmptyHomeState(now),
      status: "recovered",
      available: true,
      unreadable: raw,
      message: migrated.message,
    };
  }

  return {
    state: migrated.state,
    status: migrated.migrated ? "migrated" : "loaded",
    available: true,
  };
}

export function saveHomeState(
  state: HomeState,
  storage: Storage | null = getBrowserStorage("local"),
): SaveHomeStateResult {
  if (!storage) {
    return {
      ok: false,
      code: "unavailable",
      message: "Local storage is unavailable. Changes cannot be saved",
    };
  }

  const parsed = homeStateSchema.safeParse(state);
  if (!parsed.success) {
    return {
      ok: false,
      code: "invalid",
      message:
        parsed.error.issues[0]?.message ?? "The home state is invalid",
    };
  }

  try {
    storage.setItem(LOCAL_STATE_KEY, JSON.stringify(parsed.data));
  } catch {
    return {
      ok: false,
      code: "quota",
      message: "Local storage is full or unavailable",
    };
  }

  return { ok: true, state: parsed.data };
}

// All browser reads that may initialise/migrate and all writes share this lock.
// Without coordination the provider uses a temporary, tab-only copy.
export async function withHomeLock<T>(work: (writable: boolean) => T): Promise<T> {
  if (!navigator.locks) return work(false);
  return navigator.locks.request(LOCAL_STATE_KEY, () => work(true));
}

// Called inside withHomeLock. A reset is a new empty household, so a tab
// holding a revision-zero proposal cannot replay it after a reset.
export function commitHomeState(
  next: HomeState,
  expected: HomeState,
  storage: Storage | null = getBrowserStorage("local"),
  replacement?: "sample" | "reset",
  unreadable?: string,
): SaveHomeStateResult {
  const current = loadHomeState(storage);

  if (!current.available) {
    return {
      ok: false,
      code: "unavailable",
      message:
        current.message ?? "Local storage is unavailable. Changes cannot be saved",
    };
  }

  const recovering = replacement === "reset" && unreadable !== undefined &&
    current.unreadable === unreadable;
  if (!recovering && (current.status !== "loaded" ||
    current.state.householdId !== expected.householdId ||
    current.state.revision !== expected.revision ||
    JSON.stringify(current.state) !== JSON.stringify(homeStateSchema.parse(expected)))) {
    return {
      ok: false,
      code: "conflict",
      message:
        "Home data changed in another tab. Reloading the latest version",
      current: current.status === "loaded" ? current.state : undefined,
    };
  }

  if ((next.householdId !== expected.householdId) !== Boolean(replacement) ||
      next.revision !== (replacement === "reset" ? 0 : expected.revision + 1)) {
    return { ok: false, code: "invalid", message: "Invalid household transition" };
  }
  return saveHomeState(next, storage);
}

export function openHome(storage: Storage | null, writable: boolean): LoadHomeStateResult {
  const loaded = loadHomeState(storage);
  if (!loaded.available || !writable) return { ...loaded, available: false };
  if (loaded.status === "empty" || loaded.status === "migrated") {
    const saved = saveHomeState(loaded.state, storage);
    if (!saved.ok) return { ...loaded, available: false, message: saved.message };
  }
  return loaded;
}
