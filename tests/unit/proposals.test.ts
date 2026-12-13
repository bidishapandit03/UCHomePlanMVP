import { describe, expect, it } from "vitest";

import { addCalendarDays } from "@/lib/domain/dates";
import { createDemoHomeState, DEMO_IDS } from "@/lib/domain/fixtures";
import { proposalResponseSchema } from "@/lib/domain/schemas";
import {
  editProposalAction,
  reduceProposalDecision,
  restorePendingProposals,
  stageProposal,
} from "@/lib/domain/proposals";
import type {
  HomeState,
  PendingProposal,
  ProposalAction,
} from "@/lib/domain/schemas";

import {
  TEST_NOW_ISO,
  TEST_TODAY,
  fixedUuid,
  makeAddTaskAction,
  makePendingProposal,
  makePendingState,
  testContext,
} from "./helpers";

function demoState(): HomeState {
  return createDemoHomeState({ now: new Date(TEST_NOW_ISO) });
}

const decisionContext = testContext(500);

function decision(
  state: HomeState,
  pending: ReturnType<typeof makePendingState>,
  proposal: PendingProposal,
  action: ProposalAction,
  type: "accept" | "dismiss",
) {
  return reduceProposalDecision(
    {
      state,
      pending,
      decision: {
        decision: type,
        proposalId: proposal.proposalId,
        actionId: action.actionId,
      },
    },
    decisionContext,
  );
}

describe("sequential proposal decisions", () => {
  it("rejects a response, approval, dismissal or edit for a replaced home", () => {
    const action = makeAddTaskAction(801);
    const proposal = makePendingProposal({ actions: [action] });
    const pending = makePendingState(proposal);
    const state = { ...demoState(), householdId: fixedUuid(888) };
    const response = proposalResponseSchema.parse(proposal);
    expect(stageProposal(state, pending, response)).toMatchObject({ ok: false, code: "stale_proposal" });
    expect(restorePendingProposals(pending, state).proposals).toEqual([]);
    for (const kind of ["accept", "dismiss"] as const) {
      expect(decision(state, pending, proposal, action, kind)).toMatchObject({ ok: false, code: "stale_proposal" });
    }
    expect(editProposalAction({ state, pending, proposalId: proposal.proposalId,
      actionId: action.actionId, action })).toMatchObject({ ok: false, code: "stale_proposal" });
  });

  it("does not revive an unrelated stale proposal when accepting a sibling", () => {
    const action = makeAddTaskAction(802);
    const proposal = makePendingProposal({ baseRevision: 3, actions: [action] });
    const pending = makePendingState(proposal);
    const other = makeAddTaskAction(803, { title: "Review the kitchen" });
    const stale = makePendingProposal({ operation: "capture_task", proposalId: fixedUuid(890), actions: [other] });
    pending.proposalsByOperation.capture_task = stale;
    const accepted = decision({ ...demoState(), revision: 3 }, pending, proposal, action, "accept");
    expect(accepted.ok).toBe(true);
    if (accepted.ok) expect(decision(accepted.state, accepted.pending, stale, other, "accept"))
      .toMatchObject({ ok: false, code: "stale_proposal" });
  });

  it("accepts sibling actions one at a time without invalidating the other", () => {
    const first = makeAddTaskAction(700, {
      category: "geyser",
      title: "Check the geyser",
      targetDate: addCalendarDays(TEST_TODAY, 20),
    });
    const second = makeAddTaskAction(701, {
      category: "electrical",
      title: "Test the doorbell",
      targetDate: addCalendarDays(TEST_TODAY, 30),
    });
    const proposal = makePendingProposal({
      actions: [first, second],
    });
    const pending = makePendingState(proposal);

    const firstDecision = decision(
      demoState(),
      pending,
      proposal,
      first,
      "accept",
    );
    expect(firstDecision.ok).toBe(true);
    if (!firstDecision.ok) return;

    expect(firstDecision.state.tasks).toHaveLength(4);
    expect(firstDecision.pending.proposalsByOperation.generate_plan?.actions)
      .toHaveLength(1);
    expect(
      firstDecision.pending.proposalsByOperation.generate_plan?.baseRevision,
    ).toBe(1);
    expect(
      firstDecision.pending.proposalsByOperation.generate_plan?.blockedActions,
    ).toBeUndefined();

    const secondDecision = decision(
      firstDecision.state,
      firstDecision.pending,
      proposal,
      second,
      "accept",
    );
    expect(secondDecision.ok).toBe(true);
    if (!secondDecision.ok) return;

    expect(secondDecision.state.tasks).toHaveLength(5);
    expect(secondDecision.state.revision).toBe(2);
    expect(secondDecision.pending.proposalsByOperation).toEqual({});
  });

  it("dismisses one action and still accepts a sibling", () => {
    const first = makeAddTaskAction(710, {
      category: "geyser",
      title: "Check the geyser",
    });
    const second = makeAddTaskAction(711, {
      category: "electrical",
      title: "Test the doorbell",
    });
    const proposal = makePendingProposal({ actions: [first, second] });
    const pending = makePendingState(proposal);

    const dismissed = decision(
      demoState(),
      pending,
      proposal,
      first,
      "dismiss",
    );
    expect(dismissed.ok).toBe(true);
    if (!dismissed.ok) return;
    expect(dismissed.state.dismissals).toHaveLength(1);
    expect(dismissed.pending.proposalsByOperation.generate_plan?.actions)
      .toHaveLength(1);

    const accepted = decision(
      dismissed.state,
      dismissed.pending,
      proposal,
      second,
      "accept",
    );
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) return;
    expect(accepted.state.tasks).toHaveLength(4);
    expect(accepted.state.dismissals).toHaveLength(1);
  });

  it("marks a sibling blocked when accepting the first creates a conflict", () => {
    const first = makeAddTaskAction(720, {
      category: "geyser",
      title: "Check the geyser",
    });
    const duplicateSibling = {
      ...first,
      actionId: fixedUuid(721),
    };
    const proposal = makePendingProposal({
      actions: [first, duplicateSibling],
    });
    const pending = makePendingState(proposal);

    const accepted = decision(
      demoState(),
      pending,
      proposal,
      first,
      "accept",
    );
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) return;

    const remaining =
      accepted.pending.proposalsByOperation.generate_plan;
    expect(remaining?.actions).toHaveLength(1);
    expect(remaining?.blockedActions?.[duplicateSibling.actionId]?.code).toBe(
      "duplicate_task",
    );

    const secondAttempt = decision(
      accepted.state,
      accepted.pending,
      proposal,
      duplicateSibling,
      "accept",
    );
    expect(secondAttempt.ok).toBe(false);
    if (!secondAttempt.ok) expect(secondAttempt.code).toBe("duplicate_task");
  });

  it("rejects stale approvals but still allows dismissal", () => {
    const action = makeAddTaskAction(730);
    const proposal = makePendingProposal({
      baseRevision: 0,
      actions: [action],
    });
    const pending = makePendingState(proposal);
    const state = { ...demoState(), revision: 1 };

    const accept = decision(state, pending, proposal, action, "accept");
    expect(accept.ok).toBe(false);
    if (!accept.ok) expect(accept.code).toBe("stale_proposal");

    const dismiss = decision(state, pending, proposal, action, "dismiss");
    expect(dismiss.ok).toBe(true);
    if (dismiss.ok) {
      expect(dismiss.state.revision).toBe(2);
      expect(dismiss.pending.proposalsByOperation).toEqual({});
    }
  });

  it("does not apply the same action twice", () => {
    const action = makeAddTaskAction(740, { title: "Check the geyser" });
    const proposal = makePendingProposal({ actions: [action] });
    const pending = makePendingState(proposal);

    const accepted = decision(
      demoState(),
      pending,
      proposal,
      action,
      "accept",
    );
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) return;

    const repeatedPending = makePendingState({
      ...proposal,
      baseRevision: accepted.state.revision,
    });
    const repeated = decision(
      accepted.state,
      repeatedPending,
      proposal,
      action,
      "accept",
    );
    expect(repeated.ok).toBe(false);
    if (!repeated.ok) expect(repeated.code).toBe("already_applied");
  });

  it("suppresses a dismissed suggestion when the same context is proposed again", () => {
    const action = makeAddTaskAction(750, {
      category: "geyser",
      title: "Check the geyser",
    });
    const proposal = makePendingProposal({ actions: [action] });
    const pending = makePendingState(proposal);

    const dismissed = decision(
      demoState(),
      pending,
      proposal,
      action,
      "dismiss",
    );
    expect(dismissed.ok).toBe(true);
    if (!dismissed.ok) return;

    const retriedAction = {
      ...action,
      actionId: fixedUuid(751),
    };
    const retryProposal = makePendingProposal({
      proposalId: fixedUuid(901),
      baseRevision: dismissed.state.revision,
      actions: [retriedAction],
    });
    const retryPending = makePendingState(retryProposal);
    const retry = decision(
      dismissed.state,
      retryPending,
      retryProposal,
      retriedAction,
      "accept",
    );
    expect(retry.ok).toBe(false);
    if (!retry.ok) expect(retry.code).toBe("dismissed");
  });
});

describe("editing a proposal action", () => {
  it("updates one action without committing or invalidating siblings", () => {
    const first = makeAddTaskAction(780, {
      category: "geyser",
      title: "Check the geyser",
    });
    const second = makeAddTaskAction(781, {
      category: "electrical",
      title: "Test the doorbell",
    });
    const proposal = makePendingProposal({ actions: [first, second] });
    const pending = makePendingState(proposal);
    const state = demoState();

    if (first.type !== "add_task") throw new Error("Wrong action type");
    const editedAction: ProposalAction = {
      ...first,
      task: { ...first.task, title: "Check the geyser and temperature" },
    };

    const result = editProposalAction(
      {
        state,
        pending,
        proposalId: proposal.proposalId,
        actionId: first.actionId,
        action: editedAction,
      },
      testContext(),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(state.revision).toBe(0);
    expect(state.tasks).toHaveLength(3);

    const stored = result.pending.proposalsByOperation.generate_plan;
    expect(stored?.actions).toHaveLength(2);
    expect(stored?.actions[0]).toMatchObject({
      actionId: first.actionId,
      task: { title: "Check the geyser and temperature" },
    });
    expect(stored?.blockedActions).toBeUndefined();
    expect(
      stored?.actions.some((action) => action.actionId === second.actionId),
    ).toBe(true);
  });

  it("rejects invalid edits and stale proposals", () => {
    const first = makeAddTaskAction(790, {
      category: "geyser",
      title: "Check the geyser",
    });
    const proposal = makePendingProposal({ actions: [first] });
    const pending = makePendingState(proposal);

    if (first.type !== "add_task") throw new Error("Wrong action type");
    const outOfHorizon: ProposalAction = {
      ...first,
      task: {
        ...first.task,
        targetDate: addCalendarDays(TEST_TODAY, 120),
      },
    };

    const invalid = editProposalAction(
      {
        state: demoState(),
        pending,
        proposalId: proposal.proposalId,
        actionId: first.actionId,
        action: outOfHorizon,
      },
      testContext(),
    );
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.code).toBe("out_of_horizon");

    const stale = editProposalAction(
      {
        state: { ...demoState(), revision: 2 },
        pending,
        proposalId: proposal.proposalId,
        actionId: first.actionId,
        action: first,
      },
      testContext(),
    );
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.code).toBe("stale_proposal");

    const mismatchedId = editProposalAction(
      {
        state: demoState(),
        pending,
        proposalId: proposal.proposalId,
        actionId: first.actionId,
        action: { ...first, actionId: fixedUuid(791) },
      },
      testContext(),
    );
    expect(mismatchedId.ok).toBe(false);
    if (!mismatchedId.ok) {
      expect(mismatchedId.code).toBe("invalid_action");
    }
  });
});

describe("proposal restoration", () => {
  it("blocks locked-date changes until the user unlocks the task", () => {
    const stateWithLock = {
      ...demoState(),
      revision: 1,
      tasks: demoState().tasks.map((task) =>
        task.id === DEMO_IDS.tasks.purifierFilter
          ? { ...task, lockedDate: true }
          : task,
      ),
    };
    const updateAction: ProposalAction = {
      actionId: fixedUuid(760),
      rationale: "Test",
      contextRefs: [],
      assumptions: [],
      type: "update_task",
      taskId: DEMO_IDS.tasks.purifierFilter,
      patch: { targetDate: addCalendarDays(TEST_TODAY, 50) },
    };
    const proposal = makePendingProposal({
      baseRevision: stateWithLock.revision,
      actions: [updateAction],
    });
    const restored = restorePendingProposals(
      makePendingState(proposal),
      stateWithLock,
      new Date(TEST_NOW_ISO),
    );

    expect(restored.proposals[0].stale).toBe(false);
    expect(
      restored.proposals[0].blockedActions[updateAction.actionId]?.code,
    ).toBe("locked_date");
  });

  it("revalidates restored actions against a newer household revision", () => {
    const action = makeAddTaskAction(770);
    const pending = makePendingState(
      makePendingProposal({ baseRevision: 0, actions: [action] }),
    );
    const newer = { ...demoState(), revision: 4 };

    const restored = restorePendingProposals(
      pending,
      newer,
      new Date(TEST_NOW_ISO),
    );
    expect(restored.proposals[0].stale).toBe(true);
    expect(restored.proposals[0].proposal.baseRevision).toBe(0);
  });
});
