import { describe, expect, it } from "vitest";

import { createDemoHomeState } from "@/lib/domain/fixtures";
import { restorePendingProposals } from "@/lib/domain/proposals";
import { type HomeState } from "@/lib/domain/schemas";

import {
  LOCAL_STATE_KEY,
  commitHomeState,
  loadHomeState,
  openHome,
  saveHomeState,
} from "@/lib/store/local-store";
import { migrateHomeState } from "@/lib/store/migrations";
import {
  PROPOSALS_SESSION_KEY,
  loadPendingProposals,
  savePendingProposals,
} from "@/lib/store/proposals-session";
import {
  TEST_NOW,
  TEST_TODAY,
  fixedUuid,
  makeAddTaskAction,
  makePendingProposal,
  makePendingState,
} from "./helpers";

class MemoryStorage implements Storage {
  private readonly data = new Map<string, string>();

  get length() {
    return this.data.size;
  }

  clear() {
    this.data.clear();
  }

  getItem(key: string) {
    return this.data.get(key) ?? null;
  }

  key(index: number) {
    return Array.from(this.data.keys())[index] ?? null;
  }

  removeItem(key: string) {
    this.data.delete(key);
  }

  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

function demoState(): HomeState {
  return createDemoHomeState({ now: TEST_NOW });
}

describe("home state migration", () => {
  it("accepts the current schema version", () => {
    const result = migrateHomeState(demoState(), { now: TEST_NOW });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.migrated).toBe(false);
      expect(result.state.schemaVersion).toBe(2);
    }
  });

  it("migrates a legacy v0 snapshot with safe defaults", () => {
    const legacy = structuredClone(demoState()) as unknown as Record<
      string,
      unknown
    >;
    legacy.schemaVersion = 0;
    delete legacy.revision;
    delete legacy.dismissals;
    delete legacy.appliedActionIds;
    delete legacy.events;
    delete legacy.updatedAt;

    const result = migrateHomeState(legacy, { now: TEST_NOW });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.migrated).toBe(true);
      expect(result.state.schemaVersion).toBe(2);
      expect(result.state.revision).toBe(0);
      expect(result.state.dismissals).toEqual([]);
      expect(result.state.appliedActionIds).toEqual([]);
      expect(result.state.updatedAt).toBe(TEST_NOW.toISOString());
    }
  });

  it("fills safe defaults for sparse legacy records", () => {
    const legacy = {
      schemaVersion: 0,
      profile: { preferences: {} },
      assets: [
        {
          id: fixedUuid(801),
          category: "geyser",
          label: "Geyser",
        },
      ],
      history: [
        {
          id: fixedUuid(802),
          assetId: fixedUuid(999),
          label: "Old geyser service",
          completedOn: TEST_TODAY,
        },
      ],
      tasks: [
        {
          id: fixedUuid(803),
          category: "geyser",
          title: "Check the geyser",
          assetId: fixedUuid(999),
          targetDate: TEST_TODAY,
        },
      ],
    };

    const result = migrateHomeState(legacy, { now: TEST_NOW });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.state.assets[0].roomId).toBeNull();
    expect(result.state.assets[0].lastServicedOn).toBeNull();
    expect(result.state.history[0].assetId).toBeNull();
    expect(result.state.history[0].source).toBe("user_reported");
    expect(result.state.history[0].createdAt).toBe(TEST_NOW.toISOString());
    expect(result.state.tasks[0].assetId).toBeNull();
    expect(result.state.tasks[0]).toMatchObject({
      status: "planned",
      source: "manual",
      priority: "medium",
      rationale: "",
      contextRefs: [],
      assumptions: [],
      lockedDate: false,
      completedAt: null,
      createdAt: TEST_NOW.toISOString(),
      updatedAt: TEST_NOW.toISOString(),
    });
  });

  it("refuses future versions instead of guessing", () => {
    const future = { ...demoState(), schemaVersion: 3 };
    const result = migrateHomeState(future, { now: TEST_NOW });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("future_version");
  });

  it("reports invalid current data", () => {
    const result = migrateHomeState(
      { schemaVersion: 1, revision: 0 },
      { now: TEST_NOW },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid");
  });
});

describe("local state persistence", () => {
  it("migrates a v1 home once, preserving history, revision and the replay ledger", () => {
    const storage = new MemoryStorage();
    const legacy = { ...demoState(), householdId: undefined, schemaVersion: 1,
      revision: 13, appliedActionIds: [fixedUuid(900)] };
    storage.setItem(LOCAL_STATE_KEY, JSON.stringify(legacy));
    const first = openHome(storage, true);
    expect(first.status).toBe("migrated");
    expect(first.state).toMatchObject({ revision: 13, schemaVersion: 2,
      history: legacy.history, appliedActionIds: legacy.appliedActionIds });
    expect(openHome(storage, true).state).toEqual(first.state);
  });

  it("rejects an old household writer even at the same revision", () => {
    const storage = new MemoryStorage();
    const original = demoState();
    const replacement = { ...original, householdId: fixedUuid(903) };
    saveHomeState(replacement, storage);
    expect(commitHomeState({ ...original, revision: 1 }, original, storage))
      .toMatchObject({ ok: false, code: "conflict" });
    expect(loadHomeState(storage).state).toEqual(replacement);
  });

  it("does not overwrite future or corrupt records with a revision-zero edit", () => {
    const storage = new MemoryStorage();
    for (const raw of ["", "{", '{"schemaVersion":99}']) {
      storage.setItem(LOCAL_STATE_KEY, raw);
      const { state } = openHome(storage, true);
      expect(commitHomeState({ ...state, revision: 1 }, state, storage).ok).toBe(false);
      expect(storage.getItem(LOCAL_STATE_KEY)).toBe(raw);
    }
  });

  it("starts empty and round-trips a saved state", () => {
    const storage = new MemoryStorage();
    const empty = loadHomeState(storage, TEST_NOW);
    expect(empty.status).toBe("empty");
    expect(empty.state.revision).toBe(0);

    const state = { ...demoState(), revision: 3 };
    const saved = saveHomeState(state, storage);
    expect(saved.ok).toBe(true);

    const loaded = loadHomeState(storage, TEST_NOW);
    expect(loaded.status).toBe("loaded");
    expect(loaded.state.revision).toBe(3);
    expect(loaded.state.tasks).toHaveLength(3);
  });

  it("recovers from corrupt JSON without throwing", () => {
    const storage = new MemoryStorage();
    storage.setItem(LOCAL_STATE_KEY, "{not-json");

    const loaded = loadHomeState(storage, TEST_NOW);
    expect(loaded.status).toBe("recovered");
    expect(loaded.available).toBe(true);
    expect(loaded.state.revision).toBe(0);
    expect(loaded.message).toMatch(/could not be read/i);
  });

  it("recovers from a future schema without overwriting it", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      LOCAL_STATE_KEY,
      JSON.stringify({ ...demoState(), schemaVersion: 9 }),
    );

    const loaded = loadHomeState(storage, TEST_NOW);
    expect(loaded.status).toBe("recovered");
    expect(loaded.message).toMatch(/newer app version/i);
    expect(storage.getItem(LOCAL_STATE_KEY)).toContain('"schemaVersion":9');
  });

  it("detects cross-tab revision conflicts", () => {
    const storage = new MemoryStorage();
    saveHomeState(demoState(), storage);

    const first = { ...demoState(), revision: 1 };
    expect(commitHomeState(first, demoState(), storage).ok).toBe(true);

    const conflicting = { ...demoState(), revision: 2 };
    const result = commitHomeState(conflicting, demoState(), storage);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("conflict");
      expect(result.current?.revision).toBe(1);
    }
  });

  it("reports unavailable and full storage", () => {
    const unavailable = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
      clear: () => undefined,
      key: () => null,
      length: 0,
    } as unknown as Storage;

    const loaded = loadHomeState(unavailable, TEST_NOW);
    expect(loaded.available).toBe(false);
    expect(loaded.status).toBe("recovered");

    expect(saveHomeState(demoState(), unavailable).ok).toBe(false);

    const quotaStorage = new MemoryStorage();
    quotaStorage.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    const quota = saveHomeState(demoState(), quotaStorage);
    expect(quota.ok).toBe(false);
    if (!quota.ok) expect(quota.code).toBe("quota");
  });
});

describe("pending proposal session persistence", () => {
  it("round-trips valid pending proposals and rejects invalid ones", () => {
    const storage = new MemoryStorage();
    const pending = makePendingState(
      makePendingProposal({ actions: [makeAddTaskAction(20)] }),
    );

    expect(savePendingProposals(pending, storage)).toBe(true);
    const loaded = loadPendingProposals(storage);
    expect(loaded.status).toBe("loaded");
    expect(loaded.raw).toEqual(pending);

    const invalid = {
      ...pending,
      updatedAt: "not-a-timestamp",
    };
    expect(savePendingProposals(invalid, storage)).toBe(false);
  });

  it("recovers corrupt session JSON", () => {
    const storage = new MemoryStorage();
    storage.setItem(PROPOSALS_SESSION_KEY, "nope");
    const loaded = loadPendingProposals(storage);
    expect(loaded.status).toBe("recovered");
    expect(loaded.raw).toBeNull();
  });

  it("prunes already-applied actions on restore", () => {
    const first = makeAddTaskAction(30, { title: "First restored task" });
    const second = makeAddTaskAction(31, { title: "Second restored task" });
    const proposal = makePendingProposal({
      actions: [first, second],
    });
    const pending = makePendingState(proposal);
    const state = {
      ...demoState(),
      appliedActionIds: [first.actionId],
    };

    const restored = restorePendingProposals(pending, state, TEST_NOW);
    expect(restored.proposals).toHaveLength(1);
    expect(restored.proposals[0].proposal.actions).toHaveLength(1);
    expect(restored.proposals[0].proposal.actions[0].actionId).toBe(
      second.actionId,
    );
    expect(restored.proposals[0].stale).toBe(false);
  });

  it("marks proposals stale after an external revision change", () => {
    const proposal = makePendingProposal({
      baseRevision: 0,
      actions: [makeAddTaskAction(32)],
    });
    const pending = makePendingState(proposal);
    const state = { ...demoState(), revision: 1 };

    const restored = restorePendingProposals(pending, state, TEST_NOW);
    expect(restored.proposals).toHaveLength(1);
    expect(restored.proposals[0].stale).toBe(true);
    expect(restored.proposals[0].proposal.baseRevision).toBe(0);
  });

  it("drops proposals whose actions are all already applied", () => {
    const action = makeAddTaskAction(33);
    const pending = makePendingState(
      makePendingProposal({ actions: [action] }),
    );
    const state = {
      ...demoState(),
      appliedActionIds: [action.actionId],
    };

    const restored = restorePendingProposals(pending, state, TEST_NOW);
    expect(restored.proposals).toEqual([]);
    expect(restored.pending.proposalsByOperation).toEqual({});
  });

  it("rejects invalid raw proposal shapes", () => {
    const restored = restorePendingProposals(
      { schemaVersion: 1, proposalsByOperation: {}, updatedAt: "bad" },
      demoState(),
      TEST_NOW,
    );
    expect(restored.recovered).toBe(true);
    expect(restored.proposals).toEqual([]);
  });
});
