import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StoreProvider, useStore } from "@/lib/store/store-provider";
import { LOCAL_STATE_KEY } from "@/lib/store/local-store";
import { PROPOSALS_SESSION_KEY } from "@/lib/store/proposals-session";
import { makeAddTaskAction, makePendingProposal } from "./helpers";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

it("persists approval only after a decision, including across remounts", async () => {
  vi.stubGlobal("navigator", { locks: { request: async (_: string, run: () => unknown) => run() } });
  const mount = async () => {
    const hook = renderHook(useStore, { wrapper: StoreProvider });
    await waitFor(() => expect(hook.result.current.status).toBe("ready"));
    return hook;
  };
  const first = await mount();
  const action = makeAddTaskAction(711, { targetDate: null });
  const { proposalId, householdId, mode, operation, summary, actions, questions, assumptions, baseRevision } =
    makePendingProposal({ householdId: first.result.current.state.householdId, actions: [action] });
  await act(async () => {
    const staged = await first.result.current.stageProposal({ proposalId, householdId, mode,
      operation, summary, actions, questions, assumptions, baseRevision });
    expect(staged.ok).toBe(true);
  });
  expect(localStorage.getItem(LOCAL_STATE_KEY)).not.toContain(action.actionId);
  expect(sessionStorage.getItem(PROPOSALS_SESSION_KEY)).toContain(action.actionId);
  first.unmount();
  const second = await mount();
  expect(second.result.current.state.tasks).toHaveLength(0);
  await act(async () => {
    const accepted = await second.result.current.acceptProposal(proposalId, action.actionId);
    expect(accepted.ok).toBe(true);
  });
  second.unmount();
  const third = await mount();
  expect(third.result.current.proposals).toEqual([]);
  expect(third.result.current.state.tasks).toHaveLength(1);
  expect(third.result.current.state.appliedActionIds).toEqual([action.actionId]);
  third.unmount();
});
