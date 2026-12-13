import {
  addCalendarDays,
  todayInTimeZone,
} from "@/lib/domain/dates";
import {
  SCHEMA_VERSION,
  type PendingProposal,
  type PendingProposalsState,
  type ProposalAction,
  type ProposalsByOperation,
  type TaskDraft,
} from "@/lib/domain/schemas";
import { DEMO_IDS } from "@/lib/domain/fixtures";

export const TEST_NOW = new Date("2026-06-15T08:00:00.000+05:30");
export const TEST_TODAY = todayInTimeZone("Asia/Kolkata", TEST_NOW);
export const TEST_NOW_ISO = TEST_NOW.toISOString();

export function fixedUuid(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

export function testContext(start = 500) {
  let value = start;
  return {
    now: TEST_NOW,
    newId: () => fixedUuid(value++),
  };
}

export function actionBase(n: number) {
  return {
    actionId: fixedUuid(n),
    rationale: "Test rationale grounded in the synthetic fixture.",
    contextRefs: ["Test fixture"],
    assumptions: [],
  };
}

export function makeAddTaskAction(
  n: number,
  task: Partial<TaskDraft> = {},
): ProposalAction {
  return {
    ...actionBase(n),
    type: "add_task",
    task: {
      category: "geyser",
      title: "Check the geyser",
      assetId: null,
      targetDate: addCalendarDays(TEST_TODAY, 20),
      dueWindow: "morning",
      priority: "medium",
      ...task,
    },
  };
}

export function makePendingProposal(
  proposal: Partial<PendingProposal> &
    Pick<PendingProposal, "actions">,
): PendingProposal {
  return {
    proposalId: fixedUuid(900),
    householdId: DEMO_IDS.household,
    baseRevision: 0,
    mode: "demo",
    operation: "generate_plan",
    summary: "A synthetic test proposal.",
    questions: [],
    assumptions: [],
    createdAt: TEST_NOW_ISO,
    updatedAt: TEST_NOW_ISO,
    ...proposal,
  };
}

export function makePendingState(
  proposal: PendingProposal,
): PendingProposalsState {
  const proposalsByOperation: ProposalsByOperation = {};
  proposalsByOperation[proposal.operation] = proposal;
  return {
    schemaVersion: SCHEMA_VERSION,
    proposalsByOperation,
    updatedAt: TEST_NOW_ISO,
  };
}
