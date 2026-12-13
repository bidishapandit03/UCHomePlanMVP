import { describe, expect, it } from "vitest";

import { createDemoHomeState, DEMO_IDS } from "@/lib/domain/fixtures";
import {
  applyOnboardingDraft,
  createManualDraft,
  draftFromProposal,
  hasOnboardingChanges,
  onboardingDraftStatus,
} from "@/lib/domain/onboarding";
import type { HomeState, ProposalResponse } from "@/lib/domain/schemas";

import { actionBase, fixedUuid, testContext } from "./helpers";

function demoState(): HomeState {
  return createDemoHomeState({ now: testContext().now });
}

function onboardResponse(
  state: HomeState,
  actions: ProposalResponse["actions"],
): ProposalResponse {
  return {
    householdId: state.householdId,
    proposalId: fixedUuid(800),
    baseRevision: state.revision,
    mode: "demo",
    operation: "onboard",
    summary: "Demo fixture: review these extracted details.",
    questions: [],
    assumptions: [],
    actions,
  };
}

describe("onboarding draft", () => {
  it("starts from the current profile and reports stale or foreign drafts", () => {
    const state = demoState();
    const draft = createManualDraft(state, testContext().now);
    expect(draft).toMatchObject({
      householdId: state.householdId,
      baseRevision: state.revision,
      homeType: "2BHK apartment",
      availableDays: ["sat", "sun"],
      rooms: [],
    });
    expect(onboardingDraftStatus(draft, state)).toBe("ok");
    expect(onboardingDraftStatus(draft, { ...state, revision: state.revision + 1 })).toBe("stale");
    expect(onboardingDraftStatus(draft, { ...state, householdId: fixedUuid(77) })).toBe("foreign");
    expect(hasOnboardingChanges(draft, state)).toBe(false);
  });

  it("maps an onboard proposal into an editable draft without committing it", () => {
    const state = demoState();
    const response = onboardResponse(state, [
      {
        ...actionBase(1),
        type: "update_profile",
        profile: {
          homeType: "3BHK apartment",
          preferences: { availableDays: ["mon", "wed"], goal: "Host family" },
        },
      },
      { ...actionBase(2), type: "add_room", room: { name: "Study" } },
      {
        ...actionBase(3),
        type: "add_asset",
        asset: {
          category: "air_conditioner",
          label: "Study AC",
          roomId: DEMO_IDS.rooms.bedroom,
          lastServicedOn: null,
          modelNickname: null,
        },
      },
      {
        ...actionBase(4),
        type: "add_history",
        history: { assetId: DEMO_IDS.assets.airConditioner, label: "AC deep clean", completedOn: "2026-05-01" },
      },
    ]);

    const draft = draftFromProposal(response, state, testContext().now);
    expect(draft.homeType).toBe("3BHK apartment");
    expect(draft.availableDays).toEqual(["mon", "wed"]);
    expect(draft.goal).toBe("Host family");
    expect(draft.rooms).toEqual([{ key: `room:${fixedUuid(2)}`, name: "Study" }]);
    expect(draft.assets[0]).toMatchObject({ label: "Study AC", roomName: "Bedroom" });
    expect(draft.history[0]).toMatchObject({
      label: "AC deep clean",
      assetRef: `saved:${DEMO_IDS.assets.airConditioner}`,
    });
    expect(state.assets).toHaveLength(3);
    expect(state.profile.homeType).toBe("2BHK apartment");

    expect(() => draftFromProposal(
      { ...response, householdId: fixedUuid(77) }, state, testContext().now,
    )).toThrow(/another home/);
  });

  it("saves rooms, assets, history and profile in one revision", () => {
    const state = demoState();
    const draft = draftFromProposal(onboardResponse(state, [
      {
        ...actionBase(1),
        type: "update_profile",
        profile: { homeType: "2BHK with balcony", preferences: { availableDays: ["sat"] } },
      },
      { ...actionBase(2), type: "add_room", room: { name: "Balcony" } },
      {
        ...actionBase(3),
        type: "add_asset",
        asset: {
          category: "air_conditioner",
          label: "Balcony AC",
          roomId: null,
          lastServicedOn: null,
          modelNickname: null,
        },
      },
      {
        ...actionBase(4),
        type: "add_history",
        history: { assetId: null, label: "Balcony cleaned", completedOn: "2026-06-01" },
      },
    ]), state, testContext().now);

    const result = applyOnboardingDraft(state, draft, testContext());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.revision).toBe(state.revision + 1);
    expect(result.state.profile.homeType).toBe("2BHK with balcony");
    expect(result.state.profile.preferences.availableDays).toEqual(["sat"]);
    expect(result.state.profile.rooms.map(room => room.name)).toContain("Balcony");
    expect(result.state.assets.map(asset => asset.label)).toContain("Balcony AC");
    expect(result.state.history.at(-1)).toMatchObject({
      label: "Balcony cleaned",
      source: "demo",
      completedOn: "2026-06-01",
    });
  });

  it("rejects stale, incomplete and invalid reviews before writing", () => {
    const state = demoState();
    const draft = createManualDraft(state, testContext().now);
    const stale = { ...draft, baseRevision: state.revision + 1 };
    expect(applyOnboardingDraft(state, stale, testContext()))
      .toMatchObject({ ok: false, code: "stale_proposal" });

    const missingDate = {
      ...draft,
      history: [{ key: "history:1", label: "Deep clean", completedOn: null, assetRef: null }],
    };
    expect(applyOnboardingDraft(state, missingDate, testContext()))
      .toMatchObject({ ok: false, code: "invalid_action" });

    const future = {
      ...draft,
      history: [{ key: "history:1", label: "Deep clean", completedOn: "2026-07-01", assetRef: null }],
    };
    expect(applyOnboardingDraft(state, future, testContext()))
      .toMatchObject({ ok: false, code: "future_date" });

    const unknownRoom = {
      ...draft,
      assets: [{
        key: "asset:1",
        category: "air_conditioner" as const,
        label: "Ghost AC",
        roomName: "Garage",
        lastServicedOn: null,
        modelNickname: null,
      }],
    };
    expect(applyOnboardingDraft(state, unknownRoom, testContext()))
      .toMatchObject({ ok: false, code: "unknown_room" });
  });

  it("reuses an existing room name instead of duplicating it", () => {
    const state = demoState();
    const draft = draftFromProposal(onboardResponse(state, [
      { ...actionBase(1), type: "add_room", room: { name: "kitchen" } },
      {
        ...actionBase(2),
        type: "add_asset",
        asset: {
          category: "refrigerator",
          label: "Kitchen fridge",
          roomId: null,
          lastServicedOn: null,
          modelNickname: null,
        },
      },
    ]), state, testContext().now);
    draft.assets[0].roomName = "Kitchen";

    const result = applyOnboardingDraft(state, draft, testContext());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.profile.rooms.filter(room => room.name.toLowerCase() === "kitchen"))
      .toHaveLength(1);
    expect(result.state.assets.at(-1)?.roomId).toBe(DEMO_IDS.rooms.kitchen);
  });
});
