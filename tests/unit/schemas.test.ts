import { describe, expect, it } from "vitest";

import { createDemoHomeState } from "@/lib/domain/fixtures";
import {
  MAX_PROPOSAL_ACTIONS,
  homeStateSchema,
  pendingProposalsStateSchema,
  proposalResponseSchema,
} from "@/lib/domain/schemas";

import {
  TEST_NOW,
  fixedUuid,
  makeAddTaskAction,
  makePendingProposal,
  makePendingState,
} from "./helpers";

function demoState() {
  return createDemoHomeState({ now: TEST_NOW });
}

describe("home state schemas", () => {
  it("accepts the synthetic demo state", () => {
    const parsed = homeStateSchema.safeParse(demoState());
    expect(parsed.success).toBe(true);
  });

  it("rejects duplicate room names case-insensitively", () => {
    const state = demoState();
    state.profile.rooms[1] = {
      ...state.profile.rooms[1],
      name: "living room",
    };
    expect(homeStateSchema.safeParse(state).success).toBe(false);
  });

  it("rejects duplicate task IDs", () => {
    const state = demoState();
    state.tasks[1] = { ...state.tasks[1], id: state.tasks[0].id };
    expect(homeStateSchema.safeParse(state).success).toBe(false);
  });

  it("requires completedAt to match task status", () => {
    const completed = demoState();
    completed.tasks[0] = { ...completed.tasks[0], status: "completed" };
    expect(homeStateSchema.safeParse(completed).success).toBe(false);

    const planned = demoState();
    planned.tasks[0] = {
      ...planned.tasks[0],
      completedAt: TEST_NOW.toISOString(),
    };
    expect(homeStateSchema.safeParse(planned).success).toBe(false);
  });

  it("rejects a locked task without a target date", () => {
    const state = demoState();
    state.tasks[0] = {
      ...state.tasks[0],
      targetDate: null,
      lockedDate: true,
    };
    expect(homeStateSchema.safeParse(state).success).toBe(false);
  });
});

describe("proposal schemas", () => {
  it("accepts a grounded proposal and pending state", () => {
    const proposal = makePendingProposal({
      actions: [makeAddTaskAction(10)],
    });
    expect(proposalResponseSchema.safeParse(proposal).success).toBe(true);
    expect(
      pendingProposalsStateSchema.safeParse(makePendingState(proposal)).success,
    ).toBe(true);
  });

  it("rejects duplicate action IDs and empty actions", () => {
    const action = makeAddTaskAction(11);
    const duplicate = makePendingProposal({
      actions: [action, { ...action }],
    });
    expect(proposalResponseSchema.safeParse(duplicate).success).toBe(false);
    expect(
      pendingProposalsStateSchema.safeParse(makePendingState(duplicate))
        .success,
    ).toBe(false);

    const empty = makePendingProposal({ actions: [] });
    expect(
      pendingProposalsStateSchema.safeParse(makePendingState(empty)).success,
    ).toBe(false);
  });

  it("rejects too many actions", () => {
    const actions = Array.from(
      { length: MAX_PROPOSAL_ACTIONS + 1 },
      (_, index) => makeAddTaskAction(100 + index),
    );
    const proposal = makePendingProposal({ actions });
    expect(proposalResponseSchema.safeParse(proposal).success).toBe(false);
  });

  it("requires the stored slot to match the proposal operation", () => {
    const proposal = makePendingProposal({
      operation: "capture_task",
      actions: [makeAddTaskAction(12)],
    });
    const pending = makePendingState(proposal);
    pending.proposalsByOperation.generate_plan =
      pending.proposalsByOperation.capture_task;
    delete pending.proposalsByOperation.capture_task;

    expect(pendingProposalsStateSchema.safeParse(pending).success).toBe(false);
  });

  it("rejects profile updates without a field", () => {
    const action = {
      actionId: fixedUuid(13),
      rationale: "Test",
      contextRefs: [],
      assumptions: [],
      type: "update_profile",
      profile: {},
    };
    const proposal = makePendingProposal({
      actions: [action] as never,
    });
    expect(proposalResponseSchema.safeParse(proposal).success).toBe(false);
  });
});
