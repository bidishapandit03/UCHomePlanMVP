import { describe, expect, it } from "vitest";

import { addCalendarDays } from "@/lib/domain/dates";
import { createDemoHomeState, DEMO_IDS } from "@/lib/domain/fixtures";
import {
  actionFingerprint,
  dismissalContextFingerprint,
} from "@/lib/domain/fingerprint";
import {
  reduceHomeState,
  type ManualAction,
  type ReduceResult,
} from "@/lib/domain/reducer";
import type {
  HomeState,
  ProposalAction,
  TaskDraft,
} from "@/lib/domain/schemas";

import {
  TEST_TODAY,
  makeAddTaskAction,
  makePendingProposal,
  testContext,
} from "./helpers";

function demoState(): HomeState {
  return createDemoHomeState({ now: testContext().now });
}

function run(
  state: HomeState,
  action: ManualAction,
): ReduceResult {
  return reduceHomeState(state, action, testContext());
}

function applyAi(
  state: HomeState,
  action: ProposalAction,
  operation: "onboard" | "generate_plan" | "capture_task" | "replan" =
    "generate_plan",
): ReduceResult {
  return reduceHomeState(
    state,
    {
      type: "proposal.apply",
      proposal: makePendingProposal({
        baseRevision: state.revision,
        operation,
        actions: [action],
      }),
      actionId: action.actionId,
    },
    testContext(),
  );
}

const manualTask: TaskDraft = {
  category: "geyser",
  title: "Check the geyser",
  assetId: null,
  targetDate: addCalendarDays(TEST_TODAY, 200),
  dueWindow: null,
  priority: "medium",
};

describe("manual household CRUD", () => {
  it("corrects history in place and rejects future dates or missing assets", () => {
    const state = demoState();
    const original = state.history[0];
    const edit = { type: "history.update" as const, entryId: original.id };
    const corrected = run(state, { ...edit, patch: { label: "Corrected service", assetId: null } });
    expect(corrected).toMatchObject({ ok: true, state: { revision: 1 } });
    if (corrected.ok) expect(corrected.state.history[0]).toEqual({ ...original, label: "Corrected service", assetId: null });
    expect(run(state, { ...edit, patch: { completedOn: addCalendarDays(TEST_TODAY, 1) } }))
      .toMatchObject({ ok: false, code: "future_date" });
    expect(run(state, { ...edit, patch: { assetId: original.id } }))
      .toMatchObject({ ok: false, code: "unknown_asset" });
  });

  it("adds, renames and removes rooms without touching unrelated data", () => {
    let state = demoState();
    const added = run(state, { type: "room.add", name: "Study" });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    state = added.state;
    expect(state.profile.rooms).toHaveLength(5);

    const duplicate = run(state, { type: "room.add", name: " study " });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.code).toBe("duplicate_room");

    const renamed = run(state, {
      type: "room.rename",
      roomId: DEMO_IDS.rooms.livingRoom,
      name: "Lounge",
    });
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    expect(renamed.state.history).toHaveLength(state.history.length);
    state = renamed.state;

    const removed = run(state, {
      type: "room.remove",
      roomId: DEMO_IDS.rooms.bedroom,
    });
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    expect(
      removed.state.assets.find(
        (asset) => asset.id === DEMO_IDS.assets.airConditioner,
      )?.roomId,
    ).toBeNull();
  });

  it("adds, updates and removes assets while nulling references", () => {
    let state = demoState();
    const added = run(state, {
      type: "asset.add",
      asset: {
        category: "microwave",
        label: "Kitchen microwave",
        roomId: DEMO_IDS.rooms.kitchen,
        lastServicedOn: null,
        modelNickname: null,
      },
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    state = added.state;

    const duplicate = run(state, {
      type: "asset.add",
      asset: {
        category: "microwave",
        label: "kitchen MICROWAVE",
        roomId: null,
        lastServicedOn: null,
        modelNickname: null,
      },
    });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.code).toBe("duplicate_asset");

    const unknownRoom = run(state, {
      type: "asset.add",
      asset: {
        category: "fan",
        label: "Ceiling fan",
        roomId: "00000000-0000-4000-8000-000000009999",
        lastServicedOn: null,
        modelNickname: null,
      },
    });
    expect(unknownRoom.ok).toBe(false);
    if (!unknownRoom.ok) expect(unknownRoom.code).toBe("unknown_room");

    const removed = run(state, {
      type: "asset.remove",
      assetId: DEMO_IDS.assets.waterPurifier,
    });
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    expect(
      removed.state.tasks.find(
        (task) => task.id === DEMO_IDS.tasks.purifierFilter,
      )?.assetId,
    ).toBeNull();
    expect(
      removed.state.history.find(
        (entry) => entry.id === DEMO_IDS.history.purifierFilter,
      )?.assetId,
    ).toBeNull();
  });

  it("records history and rejects future completion dates", () => {
    let state = demoState();
    const future = run(state, {
      type: "history.add",
      entry: {
        assetId: DEMO_IDS.assets.airConditioner,
        label: "AC clean",
        completedOn: addCalendarDays(TEST_TODAY, 1),
      },
    });
    expect(future.ok).toBe(false);
    if (!future.ok) expect(future.code).toBe("future_date");

    const added = run(state, {
      type: "history.add",
      entry: {
        assetId: DEMO_IDS.assets.airConditioner,
        label: "AC clean",
        completedOn: TEST_TODAY,
      },
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    state = added.state;
    expect(
      state.history.find((entry) => entry.label === "AC clean")?.source,
    ).toBe("user_reported");

    const removed = run(state, {
      type: "history.remove",
      entryId: state.history[0].id,
    });
    expect(removed.ok).toBe(true);
  });
});

describe("task lifecycle", () => {
  it("supports manual tasks, edits, lock, defer, completion and delete", () => {
    let state = demoState();

    const past = run(state, {
      type: "task.add",
      task: { ...manualTask, targetDate: addCalendarDays(TEST_TODAY, -1) },
    });
    expect(past.ok).toBe(false);
    if (!past.ok) expect(past.code).toBe("future_date");

    const added = run(state, { type: "task.add", task: manualTask });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    state = added.state;
    const task = state.tasks.find((item) => item.title === manualTask.title);
    expect(task?.status).toBe("planned");
    expect(task?.source).toBe("manual");
    if (!task) return;

    const edited = run(state, {
      type: "task.update",
      taskId: task.id,
      patch: { targetDate: addCalendarDays(TEST_TODAY, 10) },
    });
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    state = edited.state;

    const locked = run(state, {
      type: "task.lock",
      taskId: task.id,
      locked: true,
    });
    expect(locked.ok).toBe(true);
    if (!locked.ok) return;
    state = locked.state;

    const lockedEdit = run(state, {
      type: "task.update",
      taskId: task.id,
      patch: { targetDate: addCalendarDays(TEST_TODAY, 12) },
    });
    expect(lockedEdit.ok).toBe(false);
    if (!lockedEdit.ok) expect(lockedEdit.code).toBe("locked_date");

    const lockedDefer = run(state, {
      type: "task.defer",
      taskId: task.id,
      targetDate: addCalendarDays(TEST_TODAY, 15),
    });
    expect(lockedDefer.ok).toBe(false);
    if (!lockedDefer.ok) expect(lockedDefer.code).toBe("locked_date");

    const unlocked = run(state, {
      type: "task.lock",
      taskId: task.id,
      locked: false,
    });
    expect(unlocked.ok).toBe(true);
    if (!unlocked.ok) return;
    state = unlocked.state;

    const deferred = run(state, {
      type: "task.defer",
      taskId: task.id,
      targetDate: addCalendarDays(TEST_TODAY, 30),
    });
    expect(deferred.ok).toBe(true);
    if (!deferred.ok) return;
    state = deferred.state;
    expect(state.tasks.find((item) => item.id === task.id)?.status).toBe(
      "deferred",
    );

    const completed = run(state, {
      type: "task.complete",
      taskId: task.id,
    });
    expect(completed.ok).toBe(true);
    if (!completed.ok) return;
    state = completed.state;
    expect(
      state.tasks.find((item) => item.id === task.id)?.completedAt,
    ).not.toBeNull();

    const immutable = run(state, {
      type: "task.update",
      taskId: task.id,
      patch: { title: "Changed after completion" },
    });
    expect(immutable.ok).toBe(false);
    if (!immutable.ok) expect(immutable.code).toBe("completed_immutable");

    const deleted = run(state, {
      type: "task.delete",
      taskId: task.id,
    });
    expect(deleted.ok).toBe(true);
  });

  it("rejects past and unknown references", () => {
    const state = demoState();
    const unknownAsset = run(state, {
      type: "task.add",
      task: {
        ...manualTask,
        assetId: "00000000-0000-4000-8000-000000009999",
      },
    });
    expect(unknownAsset.ok).toBe(false);
    if (!unknownAsset.ok) expect(unknownAsset.code).toBe("unknown_asset");

    const unknownRoom = run(state, {
      type: "asset.update",
      assetId: DEMO_IDS.assets.airConditioner,
      patch: {
        roomId: "00000000-0000-4000-8000-000000009999",
      },
    });
    expect(unknownRoom.ok).toBe(false);
    if (!unknownRoom.ok) expect(unknownRoom.code).toBe("unknown_room");
  });
});

describe("AI proposal guards", () => {
  it("enforces the 90-day horizon and duplicate task rules", () => {
    const state = demoState();
    const outOfHorizon = applyAi(
      state,
      makeAddTaskAction(50, {
        title: "Plan a geyser check",
        targetDate: addCalendarDays(TEST_TODAY, 100),
      }),
    );
    expect(outOfHorizon.ok).toBe(false);
    if (!outOfHorizon.ok) expect(outOfHorizon.code).toBe("out_of_horizon");

    const duplicate = applyAi(
      state,
      makeAddTaskAction(51, {
        category: "air_conditioner",
        title: "clean the BEDROOM ac filter",
        assetId: DEMO_IDS.assets.airConditioner,
      }),
    );
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.code).toBe("duplicate_task");
  });

  it("blocks AI updates to completed tasks and locked dates", () => {
    let actual = demoState();
    const first = run(actual, {
      type: "task.complete",
      taskId: DEMO_IDS.tasks.acFilter,
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    actual = first.state;

    const completedUpdate = applyAi(actual, {
      actionId: "00000000-0000-4000-8000-000000000601",
      rationale: "Test",
      contextRefs: [],
      assumptions: [],
      type: "update_task",
      taskId: DEMO_IDS.tasks.acFilter,
      patch: { priority: "low" },
    });
    expect(completedUpdate.ok).toBe(false);
    if (!completedUpdate.ok) {
      expect(completedUpdate.code).toBe("completed_immutable");
    }

    let lockedState = demoState();
    const locked = run(lockedState, {
      type: "task.lock",
      taskId: DEMO_IDS.tasks.purifierFilter,
      locked: true,
    });
    expect(locked.ok).toBe(true);
    if (!locked.ok) return;
    lockedState = locked.state;

    const lockedUpdate = applyAi(lockedState, {
      actionId: "00000000-0000-4000-8000-000000000602",
      rationale: "Test",
      contextRefs: [],
      assumptions: [],
      type: "update_task",
      taskId: DEMO_IDS.tasks.purifierFilter,
      patch: { targetDate: addCalendarDays(TEST_TODAY, 45) },
    });
    expect(lockedUpdate.ok).toBe(false);
    if (!lockedUpdate.ok) expect(lockedUpdate.code).toBe("locked_date");
  });

  it("applies profile and asset changes only within onboard scope", () => {
    let state = demoState();
    const profileAction: ProposalAction = {
      actionId: "00000000-0000-4000-8000-000000000603",
      rationale: "Test",
      contextRefs: [],
      assumptions: [],
      type: "update_profile",
      profile: { homeType: "3BHK apartment" },
    };

    const wrongScope = applyAi(state, profileAction, "generate_plan");
    expect(wrongScope.ok).toBe(false);
    if (!wrongScope.ok) expect(wrongScope.code).toBe("invalid_action");

    const applied = applyAi(state, profileAction, "onboard");
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;
    state = applied.state;
    expect(state.profile.homeType).toBe("3BHK apartment");

    const assetAction: ProposalAction = {
      actionId: "00000000-0000-4000-8000-000000000604",
      rationale: "Test",
      contextRefs: [],
      assumptions: [],
      type: "add_asset",
      asset: {
        category: "fan",
        label: "Ceiling fan",
        roomId: DEMO_IDS.rooms.livingRoom,
        lastServicedOn: null,
        modelNickname: null,
      },
    };
    const assetApplied = applyAi(state, assetAction, "onboard");
    expect(assetApplied.ok).toBe(true);
    if (assetApplied.ok) expect(assetApplied.state.assets).toHaveLength(4);
  });

  it("suppresses a dismissed action until relevant context changes", () => {
    const state = demoState();
    const action = makeAddTaskAction(610, {
      title: "Check the geyser",
      targetDate: addCalendarDays(TEST_TODAY, 25),
    });
    const dismissed = run(state, {
      type: "dismissal.add",
      dismissal: {
        fingerprint: actionFingerprint(action),
        contextFingerprint: dismissalContextFingerprint(state, action),
        dismissedAt: state.updatedAt,
      },
    });
    expect(dismissed.ok).toBe(true);
    if (!dismissed.ok) return;

    const sameContext = applyAi(dismissed.state, {
      ...action,
      actionId: "00000000-0000-4000-8000-000000000611",
    });
    expect(sameContext.ok).toBe(false);
    if (!sameContext.ok) expect(sameContext.code).toBe("dismissed");

    const changedState = {
      ...dismissed.state,
      profile: {
        ...dismissed.state.profile,
        preferences: {
          ...dismissed.state.profile.preferences,
          availableDays: ["wed" as const],
        },
      },
    };
    const changedContext = applyAi(changedState, {
      ...action,
      actionId: "00000000-0000-4000-8000-000000000612",
    });
    expect(changedContext.ok).toBe(true);
  });

  it("tracks applied action IDs for idempotency", () => {
    const state = demoState();
    const action = makeAddTaskAction(620, { title: "Book geyser upkeep" });
    const applied = applyAi(state, action);
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;
    expect(applied.state.appliedActionIds).toContain(action.actionId);

    const repeated = applyAi(applied.state, action);
    expect(repeated.ok).toBe(false);
    if (!repeated.ok) expect(repeated.code).toBe("already_applied");
  });

  it("returns no_changes for a no_action proposal", () => {
    const state = demoState();
    const result = applyAi(state, {
      actionId: "00000000-0000-4000-8000-000000000630",
      rationale: "No maintenance requirement is present.",
      contextRefs: [],
      assumptions: [],
      type: "no_action",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("no_changes");
  });
});
