import { todayInTimeZone } from "./dates";
import {
  actionFingerprint,
  dismissalContextFingerprint,
} from "./fingerprint";
import {
  reduceHomeState,
  validateActionForRebase,
  type MutationContext,
  type ReduceFailure,
} from "./reducer";
import {
  SCHEMA_VERSION,
  pendingProposalsStateSchema,
  proposalActionSchema,
  proposalResponseSchema,
  type BlockedAction,
  type HomeState,
  type PendingProposal,
  type PendingProposalsState,
  type ProposalAction,
  type ProposalOperation,
  type ProposalsByOperation,
} from "./schemas";

export const PROPOSAL_OPERATIONS: ProposalOperation[] = [
  "onboard",
  "generate_plan",
  "capture_task",
  "replan",
];

export type ProposalDecision =
  | { decision: "accept"; proposalId: string; actionId: string }
  | { decision: "dismiss"; proposalId: string; actionId: string };

export type ProposalDecisionResult =
  | {
      ok: true;
      state: HomeState;
      pending: PendingProposalsState;
    }
  | ReduceFailure;

export type ProposalEditResult =
  | { ok: true; pending: PendingProposalsState }
  | ReduceFailure;

export type RestoredProposal = {
  operation: ProposalOperation;
  proposal: PendingProposal;
  stale: boolean;
  blockedActions: Record<string, BlockedAction>;
};

export type RestoreProposalsResult = {
  pending: PendingProposalsState;
  proposals: RestoredProposal[];
  recovered: boolean;
};

export function createEmptyPendingProposals(
  now: Date = new Date(),
): PendingProposalsState {
  return {
    schemaVersion: SCHEMA_VERSION,
    proposalsByOperation: {},
    updatedAt: now.toISOString(),
  };
}

function findProposal(
  pending: PendingProposalsState,
  proposalId: string,
): { operation: ProposalOperation; proposal: PendingProposal } | null {
  for (const operation of PROPOSAL_OPERATIONS) {
    const proposal = pending.proposalsByOperation[operation];
    if (proposal?.proposalId === proposalId) {
      return { operation, proposal };
    }
  }
  return null;
}

export function stageProposal(
  state: HomeState,
  pending: PendingProposalsState,
  response: unknown,
  now = new Date(),
): ProposalEditResult {
  const parsed = proposalResponseSchema.strict().safeParse(response);
  if (!parsed.success) return { ok: false, code: "invalid_action", message: "Invalid proposal" };
  const proposal = parsed.data;
  if (proposal.householdId !== state.householdId || proposal.baseRevision !== state.revision) {
    return { ok: false, code: "stale_proposal", message: "Your home changed. Refresh suggestions." };
  }
  if (proposal.actions.some(a => state.appliedActionIds.includes(a.actionId))) {
    return { ok: false, code: "already_applied", message: "Suggestion already applied" };
  }
  const slots = { ...pending.proposalsByOperation };
  const stamp = now.toISOString();
  if (proposal.actions.length) {
    slots[proposal.operation] = { ...proposal, createdAt: stamp, updatedAt: stamp };
  } else {
    delete slots[proposal.operation];
  }
  const restored = restorePendingProposals({ ...pending, proposalsByOperation: slots }, state, now);
  if (restored.recovered) return { ok: false, code: "invalid_action", message: "Invalid suggestion IDs" };
  return { ok: true, pending: restored.pending };
}

function removeAction(
  pending: PendingProposalsState,
  proposalId: string,
  actionId: string,
  nowIso: string,
): PendingProposalsState {
  const next: ProposalsByOperation = {};

  for (const operation of PROPOSAL_OPERATIONS) {
    const proposal = pending.proposalsByOperation[operation];
    if (!proposal) continue;

    if (proposal.proposalId !== proposalId) {
      next[operation] = proposal;
      continue;
    }

    const actions = proposal.actions.filter(
      (action) => action.actionId !== actionId,
    );
    if (actions.length === 0) continue;

    const blockedActions = proposal.blockedActions
      ? Object.fromEntries(
          Object.entries(proposal.blockedActions).filter(
            ([blockedId]) => blockedId !== actionId,
          ),
        )
      : undefined;

    next[operation] = {
      ...proposal,
      actions,
      updatedAt: nowIso,
      blockedActions:
        blockedActions && Object.keys(blockedActions).length > 0
          ? blockedActions
          : undefined,
    };
  }

  return {
    ...pending,
    proposalsByOperation: next,
    updatedAt: nowIso,
  };
}

function rebasePendingProposals(
  pending: PendingProposalsState,
  state: HomeState,
  nowIso: string,
  decided?: PendingProposal,
): PendingProposalsState {
  const slots = { ...pending.proposalsByOperation };
  if (decided && decided.householdId === state.householdId &&
      decided.baseRevision === state.revision - 1) {
    const siblings = slots[decided.operation];
    if (siblings?.proposalId === decided.proposalId) {
      slots[decided.operation] = { ...siblings, baseRevision: state.revision };
    }
  }
  return restorePendingProposals({ ...pending, proposalsByOperation: slots }, state, new Date(nowIso)).pending;
}

export function reduceProposalDecision(
  input: {
    state: HomeState;
    pending: PendingProposalsState;
    decision: ProposalDecision;
  },
  context: MutationContext = {},
): ProposalDecisionResult {
  const { state, pending, decision } = input;
  const now = context.now ?? new Date();
  const nowIso = now.toISOString();
  const found = findProposal(pending, decision.proposalId);

  if (!found) {
    return {
      ok: false,
      code: "invalid_action",
      message: "That suggestion is no longer available",
    };
  }

  const { proposal } = found;
  if (proposal.householdId !== state.householdId) {
    return { ok: false, code: "stale_proposal", message: "This suggestion belongs to another home" };
  }
  const action = proposal.actions.find(
    (item) => item.actionId === decision.actionId,
  );

  if (!action) {
    return {
      ok: false,
      code: "unknown_proposal_action",
      message: "That suggestion no longer exists",
    };
  }

  if (decision.decision === "accept") {
    const result = reduceHomeState(
      state,
      {
        type: "proposal.apply",
        proposal,
        actionId: action.actionId,
      },
      context,
    );

    if (!result.ok) return result;

    const pendingWithoutAction = removeAction(
      pending,
      proposal.proposalId,
      action.actionId,
      nowIso,
    );

    return {
      ok: true,
      state: result.state,
      pending: rebasePendingProposals(
        pendingWithoutAction,
        result.state,
        nowIso,
        proposal,
      ),
    };
  }

  if (state.appliedActionIds.includes(action.actionId)) {
    return {
      ok: false,
      code: "already_applied",
      message: "This suggestion was already applied",
    };
  }

  const dismissal = {
    fingerprint: actionFingerprint(action),
    contextFingerprint: dismissalContextFingerprint(state, action),
    dismissedAt: nowIso,
  };

  const result = reduceHomeState(
    state,
    { type: "dismissal.add", dismissal },
    context,
  );

  if (!result.ok) return result;

  const pendingWithoutAction = removeAction(
    pending,
    proposal.proposalId,
    action.actionId,
    nowIso,
  );

  return {
    ok: true,
    state: result.state,
    pending: rebasePendingProposals(
      pendingWithoutAction,
      result.state,
      nowIso,
      proposal,
    ),
  };
}

export function editProposalAction(
  input: {
    state: HomeState;
    pending: PendingProposalsState;
    proposalId: string;
    actionId: string;
    action: ProposalAction;
  },
  context: MutationContext = {},
): ProposalEditResult {
  const { state, pending, proposalId, actionId, action } = input;
  const now = context.now ?? new Date();
  const nowIso = now.toISOString();
  const found = findProposal(pending, proposalId);

  if (!found) {
    return {
      ok: false,
      code: "invalid_action",
      message: "That suggestion is no longer available",
    };
  }

  const parsedAction = proposalActionSchema.safeParse(action);
  if (!parsedAction.success) {
    return {
      ok: false,
      code: "invalid_action",
      message:
        parsedAction.error.issues[0]?.message ??
        "The edited suggestion is invalid",
    };
  }

  if (parsedAction.data.actionId !== actionId) {
    return {
      ok: false,
      code: "invalid_action",
      message: "An edited suggestion must keep its action ID",
    };
  }

  const { proposal } = found;
  if (proposal.householdId !== state.householdId || proposal.baseRevision !== state.revision) {
    return {
      ok: false,
      code: "stale_proposal",
      message:
        "Your home changed since this suggestion was created. Refresh suggestions",
    };
  }

  if (state.appliedActionIds.includes(actionId)) {
    return {
      ok: false,
      code: "already_applied",
      message: "This suggestion was already applied",
    };
  }

  const currentAction = proposal.actions.find(
    (item) => item.actionId === actionId,
  );
  if (!currentAction) {
    return {
      ok: false,
      code: "unknown_proposal_action",
      message: "That suggestion no longer exists",
    };
  }

  if (currentAction.type !== parsedAction.data.type ||
      (currentAction.type === "update_task" && parsedAction.data.type === "update_task" &&
        currentAction.taskId !== parsedAction.data.taskId)) {
    return { ok: false, code: "invalid_action", message: "The suggestion target cannot change" };
  }
  const actions = proposal.actions.map((item) =>
    item.actionId === actionId ? parsedAction.data : item,
  );
  const today = todayInTimeZone(state.profile.preferences.timezone, now);
  const check = validateActionForRebase(
    state,
    { ...proposal, actions },
    parsedAction.data,
    today,
  );
  if (!check.ok) return check;

  const edited: PendingProposal = {
    ...proposal,
    actions,
    updatedAt: nowIso,
  };
  const next: ProposalsByOperation = {
    ...pending.proposalsByOperation,
    [proposal.operation]: edited,
  };

  return {
    ok: true,
    pending: rebasePendingProposals(
      {
        ...pending,
        proposalsByOperation: next,
        updatedAt: nowIso,
      },
      state,
      nowIso,
    ),
  };
}

export function restorePendingProposals(
  raw: unknown,
  state: HomeState,
  now: Date = new Date(),
): RestoreProposalsResult {
  const nowIso = now.toISOString();
  const empty = createEmptyPendingProposals(now);

  if (raw === null || raw === undefined) {
    return { pending: empty, proposals: [], recovered: false };
  }

  const parsed = pendingProposalsStateSchema.safeParse(raw);
  if (!parsed.success) {
    return { pending: empty, proposals: [], recovered: true };
  }

  const today = todayInTimeZone(
    state.profile.preferences.timezone,
    now,
  );
  const next: ProposalsByOperation = {};
  const proposals: RestoredProposal[] = [];

  for (const operation of PROPOSAL_OPERATIONS) {
    const proposal = parsed.data.proposalsByOperation[operation];
    if (!proposal || proposal.householdId !== state.householdId ||
        proposal.baseRevision > state.revision) continue;

    const actions = proposal.actions.filter(
      (action) => !state.appliedActionIds.includes(action.actionId),
    );
    if (actions.length === 0) continue;

    const stale = proposal.baseRevision !== state.revision;
    const blockedActions: Record<string, BlockedAction> = {};

    for (const action of actions) {
      const check = validateActionForRebase(
        state,
        { ...proposal, actions },
        action,
        today,
      );
      if (!check.ok) {
        blockedActions[action.actionId] = {
          code: check.code,
          message: check.message,
        };
      }
    }

    const updated: PendingProposal = {
      ...proposal,
      actions,
      baseRevision: stale ? proposal.baseRevision : state.revision,
      updatedAt: stale ? proposal.updatedAt : nowIso,
      blockedActions:
        Object.keys(blockedActions).length > 0 ? blockedActions : undefined,
    };

    next[operation] = updated;
    proposals.push({
      operation,
      proposal: updated,
      stale,
      blockedActions,
    });
  }

  return {
    pending: {
      ...parsed.data,
      proposalsByOperation: next,
      updatedAt: nowIso,
    },
    proposals,
    recovered: false,
  };
}
