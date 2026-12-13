"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { createDemoHomeState } from "@/lib/domain/fixtures";
import { createId } from "@/lib/domain/id";
import { applyOnboardingDraft, type OnboardingDraft } from "@/lib/domain/onboarding";
import {
  createEmptyPendingProposals, editProposalAction, reduceProposalDecision,
  restorePendingProposals, stageProposal, type RestoredProposal,
} from "@/lib/domain/proposals";
import { reduceHomeState, type ManualAction, type ReduceResult } from "@/lib/domain/reducer";
import type { HomeState, PendingProposalsState, ProposalAction } from "@/lib/domain/schemas";
import { getBrowserStorage } from "./browser-storage";
import { commitHomeState, LOCAL_STATE_KEY, openHome, withHomeLock } from "./local-store";
import { createEmptyHomeState } from "./migrations";
import { clearPendingProposals, loadPendingProposals, savePendingProposals } from "./proposals-session";

export type StoreStatus = "loading" | "ready" | "recovered" | "unavailable";
type Snapshot = {
  state: HomeState;
  pending: PendingProposalsState;
  proposals: RestoredProposal[];
  status: StoreStatus;
  sessionAvailable: boolean;
  unreadable?: string;
};
type ManualEdit = Exclude<ManualAction, { type: "proposal.apply" | "dismissal.add" }>;
type Write = Promise<ReduceResult>;
type Store = Omit<Snapshot, "unreadable"> & {
  dispatch: (action: ManualEdit) => Write;
  stageProposal: (response: unknown) => Write;
  acceptProposal: (proposalId: string, actionId: string) => Write;
  dismissProposal: (proposalId: string, actionId: string) => Write;
  editProposalAction: (proposalId: string, actionId: string, action: ProposalAction) => Write;
  saveOnboarding: (draft: OnboardingDraft) => Write;
  loadSample: () => Write;
  resetLocalData: () => Write;
};
const StoreContext = createContext<Store | null>(null);

function initial(): Snapshot {
  return { state: createEmptyHomeState(), pending: createEmptyPendingProposals(),
    proposals: [], status: "loading", sessionAvailable: true };
}

function failed(message: string): ReduceResult {
  toast.error(message);
  return { ok: false, code: "invalid_state", message };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState(initial);
  const latest = useRef(snapshot);

  const publish = useCallback((state: HomeState, raw: unknown, status: StoreStatus,
    unreadable?: string) => {
    const restored = restorePendingProposals(raw, state);
    const { pending, proposals } = restored;
    // Never persist drafts against an uncommitted, temporary household.
    const sessionAvailable = status === "ready" && (proposals.length
      ? savePendingProposals(pending) : clearPendingProposals());
    if (restored.recovered) toast.warning("Invalid suggestions were discarded.");
    if (!sessionAvailable && status === "ready" && latest.current.sessionAvailable) {
      toast.warning("Suggestions may not survive a refresh in this tab.");
    }
    latest.current = { state, pending, proposals, status, unreadable, sessionAvailable };
    setSnapshot(latest.current);
  }, []);

  const hydrate = useCallback((writable: boolean) => {
    const loaded = openHome(getBrowserStorage("local"), writable);
    const session = loadPendingProposals();
    const status = !loaded.available ? "unavailable" : loaded.unreadable !== undefined
      ? "recovered" : "ready";
    if (loaded.message) toast.warning(loaded.message);
    if (session.message) toast.warning(session.message);
    publish(loaded.state, session.raw, status, loaded.unreadable);
  }, [publish]);

  useEffect(() => {
    let active = true;
    function refresh() {
      void withHomeLock(writable => {
        if (!active || latest.current.status === "unavailable") return;
        hydrate(writable);
      }).catch(() => { if (active) hydrate(false); });
    }
    function onStorage(event: StorageEvent) {
      if (event.key === null || event.key === LOCAL_STATE_KEY) refresh();
    }
    window.addEventListener("storage", onStorage);
    refresh();
    return () => {
      active = false;
      window.removeEventListener("storage", onStorage);
    };
  }, [hydrate]);

  // Capture the rendered snapshot, not whichever household happens to be
  // current when a queued click (or an old confirmation dialog) resolves.
  async function write(
    change: () => ReduceResult | { ok: true; pending: PendingProposalsState; state?: HomeState },
    replacement?: "sample" | "reset",
  ): Write {
    const { state, pending, status, unreadable } = snapshot;
    const run = (writable: boolean): ReduceResult => {
      if (snapshot !== latest.current || status === "loading") {
        return failed("Your home changed. Review the latest details first.");
      }
      if (status === "recovered" && replacement !== "reset") {
        return failed("Your saved data is protected. Reset explicitly to start over.");
      }
      const result = change();
      if (!result.ok) {
        toast.error(result.message);
        return result;
      }
      const next = result.state ?? state;
      const drafts = replacement ? createEmptyPendingProposals() :
        "pending" in result ? result.pending : pending;
      if (status === "unavailable") {
        if (replacement === "reset") return failed("Cannot clear browser data while storage is unavailable.");
        publish(next, drafts, "unavailable");
        return { ok: true, state: next };
      }
      if (!writable) return failed("Cannot safely coordinate this save. Refresh and try again.");
      if (result.state) {
        const saved = commitHomeState(next, state, getBrowserStorage("local"), replacement, unreadable);
        if (!saved.ok) {
          if (saved.code === "conflict") hydrate(true);
          return failed(saved.message);
        }
      } else {
        // A response can arrive after another tab has committed but before
        // this tab has received its storage event.
        const current = openHome(getBrowserStorage("local"), true);
        if (!current.available || current.state.householdId !== state.householdId ||
            current.state.revision !== state.revision) {
          hydrate(true);
          return failed("Your home changed. Refresh suggestions.");
        }
      }
      publish(next, drafts, "ready");
      return { ok: true, state: next };
    };
    try {
      return snapshot.status === "unavailable" ? run(false) : await withHomeLock(run);
    } catch {
      return failed("Unable to save safely. Please refresh and try again.");
    }
  }

  const { state, pending, proposals, sessionAvailable, status } = snapshot;
  const decide = (decision: "accept" | "dismiss", proposalId: string, actionId: string) =>
    write(() => reduceProposalDecision({ state, pending, decision: { decision, proposalId, actionId } }));
  const value: Store = {
    state, pending, proposals, sessionAvailable, status,
    dispatch: action => write(() => reduceHomeState(state, action)),
    stageProposal: response => write(() => stageProposal(state, pending, response)),
    acceptProposal: (id, action) => decide("accept", id, action),
    dismissProposal: (id, action) => decide("dismiss", id, action),
    editProposalAction: (proposalId, actionId, action) => write(() =>
      editProposalAction({ state, pending, proposalId, actionId, action })),
    saveOnboarding: draft => write(() => applyOnboardingDraft(state, draft)),
    loadSample: () => write(() => ({ ok: true, state: createDemoHomeState({
      householdId: createId(), revision: state.revision + 1,
    }) }), "sample"),
    resetLocalData: () => write(() => ({ ok: true, state: createEmptyHomeState() }), "reset"),
  };
  return (
    <StoreContext.Provider value={value}>
      <div data-store-status={status} data-store-revision={state.revision}>{children}</div>
    </StoreContext.Provider>
  );
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore must be used inside StoreProvider");
  return store;
}
