import { z } from "zod";

import { todayInTimeZone } from "./dates";
import { normalizeText } from "./fingerprint";
import { createId } from "./id";
import type { MutationContext, ReduceResult } from "./reducer";
import {
  homeProfileSchema,
  homeStateSchema,
  isoTimestampSchema,
  maintenanceCategorySchema,
  proposalResponseSchema,
  uuidSchema,
  dayOfWeekSchema,
  dateOnlySchema,
  type HomeState,
} from "./schemas";

const draftKey = z.string().trim().min(1).max(120);

const draftRoomSchema = z.strictObject({
  key: draftKey,
  name: z.string().max(60),
});

const draftAssetSchema = z.strictObject({
  key: draftKey,
  category: maintenanceCategorySchema,
  label: z.string().max(80),
  roomName: z.string().max(60).nullable(),
  lastServicedOn: dateOnlySchema.nullable(),
  modelNickname: z.string().max(80).nullable(),
});

const draftHistorySchema = z.strictObject({
  key: draftKey,
  label: z.string().max(120),
  completedOn: dateOnlySchema.nullable(),
  assetRef: z.string().max(200).nullable(),
});

const draftEventSchema = z.strictObject({
  label: z.string().max(120),
  date: dateOnlySchema.nullable(),
});

// Pending onboarding review. Kept in sessionStorage only and re-checked
// against the current household before saving.
export const onboardingDraftSchema = z.strictObject({
  schemaVersion: z.literal(1),
  householdId: uuidSchema,
  baseRevision: z.int().nonnegative(),
  proposalId: uuidSchema.nullable(),
  mode: z.enum(["live", "demo", "manual"]),
  summary: z.string().max(500),
  questions: z.array(z.string().max(240)).max(5),
  assumptions: z.array(z.string().max(240)).max(8),
  homeType: z.string().max(60).nullable(),
  availableDays: z.array(dayOfWeekSchema).max(7),
  goal: z.string().max(200).nullable(),
  event: draftEventSchema.nullable(),
  rooms: z.array(draftRoomSchema).max(30),
  assets: z.array(draftAssetSchema).max(100),
  history: z.array(draftHistorySchema).max(100),
  updatedAt: isoTimestampSchema,
});

export type OnboardingDraft = z.infer<typeof onboardingDraftSchema>;
export type OnboardingDraftStatus = "ok" | "stale" | "foreign";

function emptyLists() {
  return { rooms: [], assets: [], history: [] };
}

function currentProfile(state: HomeState) {
  const { homeType, preferences } = state.profile;
  return {
    homeType,
    availableDays: preferences.availableDays,
    goal: preferences.goal,
    event: preferences.event,
  };
}

export function createManualDraft(
  state: HomeState,
  now: Date = new Date(),
): OnboardingDraft {
  return {
    schemaVersion: 1,
    householdId: state.householdId,
    baseRevision: state.revision,
    proposalId: null,
    mode: "manual",
    summary: "",
    questions: [],
    assumptions: [],
    ...currentProfile(state),
    ...emptyLists(),
    updatedAt: now.toISOString(),
  };
}

// Copy an AI onboarding proposal into an editable draft. Existing profile
// fields are retained when the description did not mention them.
export function draftFromProposal(
  proposal: unknown,
  state: HomeState,
  now: Date = new Date(),
): OnboardingDraft {
  const parsed = proposalResponseSchema.strict().safeParse(proposal);
  if (!parsed.success || parsed.data.operation !== "onboard") {
    throw new Error("That onboarding response could not be read");
  }
  const response = parsed.data;
  if (response.householdId !== state.householdId) {
    throw new Error("That onboarding response belongs to another home");
  }

  const draft: OnboardingDraft = {
    schemaVersion: 1,
    householdId: state.householdId,
    baseRevision: response.baseRevision,
    proposalId: response.proposalId,
    mode: response.mode,
    summary: response.summary,
    questions: response.questions,
    assumptions: response.assumptions,
    ...currentProfile(state),
    ...emptyLists(),
    updatedAt: now.toISOString(),
  };

  for (const action of response.actions) {
    switch (action.type) {
      case "update_profile": {
        if (action.profile.homeType !== undefined) {
          draft.homeType = action.profile.homeType;
        }
        if (action.profile.preferences?.availableDays !== undefined) {
          draft.availableDays = action.profile.preferences.availableDays;
        }
        if (action.profile.preferences?.goal !== undefined) {
          draft.goal = action.profile.preferences.goal;
        }
        if (action.profile.preferences?.event !== undefined) {
          draft.event = action.profile.preferences.event;
        }
        break;
      }
      case "add_room":
        draft.rooms.push({
          key: `room:${action.actionId}`,
          name: action.room.name,
        });
        break;
      case "add_asset": {
        const room = action.asset.roomId
          ? state.profile.rooms.find((item) => item.id === action.asset.roomId)
          : undefined;
        draft.assets.push({
          key: `asset:${action.actionId}`,
          category: action.asset.category,
          label: action.asset.label,
          roomName: room?.name ?? null,
          lastServicedOn: action.asset.lastServicedOn,
          modelNickname: action.asset.modelNickname,
        });
        break;
      }
      case "add_history": {
        const asset = action.history.assetId
          ? state.assets.find((item) => item.id === action.history.assetId)
          : undefined;
        draft.history.push({
          key: `history:${action.actionId}`,
          label: action.history.label,
          completedOn: action.history.completedOn,
          assetRef: asset ? `saved:${asset.id}` : null,
        });
        break;
      }
      default:
        break;
    }
  }

  return draft;
}

export function onboardingDraftStatus(
  draft: OnboardingDraft,
  state: HomeState,
): OnboardingDraftStatus {
  if (draft.householdId !== state.householdId) return "foreign";
  if (draft.baseRevision !== state.revision) return "stale";
  return "ok";
}

export function hasOnboardingChanges(
  draft: OnboardingDraft,
  state: HomeState,
): boolean {
  const profile = currentProfile(state);
  return (
    draft.rooms.some((room) => room.name.trim().length > 0) ||
    draft.assets.some((asset) => asset.label.trim().length > 0) ||
    draft.history.some((entry) => entry.label.trim().length > 0) ||
    (draft.homeType?.trim() ?? "") !== (profile.homeType ?? "") ||
    draft.availableDays.join(",") !== profile.availableDays.join(",") ||
    (draft.goal?.trim() ?? "") !== (profile.goal ?? "") ||
    (draft.event?.label.trim() ?? "") !== (profile.event?.label ?? "") ||
    (draft.event?.date ?? null) !== (profile.event?.date ?? null)
  );
}

function trimOrNull(value: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function failure(code: "invalid_action" | "stale_proposal" | "future_date" | "duplicate_room" | "duplicate_asset" | "unknown_room" | "unknown_asset" | "limit_reached" | "no_changes", message: string) {
  return { ok: false as const, code, message };
}

export function applyOnboardingDraft(
  state: HomeState,
  draft: OnboardingDraft,
  context: MutationContext = {},
): ReduceResult {
  if (onboardingDraftStatus(draft, state) !== "ok") {
    return failure(
      "stale_proposal",
      "Your home changed while you were reviewing. Extract the details again.",
    );
  }

  const parsedDraft = onboardingDraftSchema.safeParse(draft);
  if (!parsedDraft.success) {
    return failure(
      "invalid_action",
      parsedDraft.error.issues[0]?.message ?? "The review details are invalid",
    );
  }
  const review = parsedDraft.data;
  const now = context.now ?? new Date();
  const nowIso = now.toISOString();
  const newId = context.newId ?? createId;
  const today = todayInTimeZone(state.profile.preferences.timezone, now);

  const rooms = [...state.profile.rooms];
  const roomByName = new Map(
    rooms.map((room) => [normalizeText(room.name), room]),
  );

  for (const room of review.rooms) {
    const name = room.name.trim();
    if (!name) continue;
    const key = normalizeText(name);
    if (roomByName.has(key)) continue;
    if (rooms.length >= 30) {
      return failure("limit_reached", "You can add up to 30 rooms");
    }
    const created = { id: newId(), name };
    rooms.push(created);
    roomByName.set(key, created);
  }

  const assets = [...state.assets];
  const assetByKey = new Map<string, string>();
  const seenAssets = new Set(
    assets.map((asset) => `${asset.category}:${normalizeText(asset.label)}`),
  );

  for (const asset of review.assets) {
    const label = asset.label.trim();
    if (!label) continue;
    const roomName = asset.roomName?.trim();
    const roomId = roomName
      ? (roomByName.get(normalizeText(roomName))?.id ?? null)
      : null;
    if (roomName && !roomId) {
      return failure("unknown_room", `Choose a saved room for ${label}`);
    }
    const lastServicedOn = asset.lastServicedOn;
    if (lastServicedOn && lastServicedOn > today) {
      return failure("future_date", "A past service date cannot be in the future");
    }
    const fingerprint = `${asset.category}:${normalizeText(label)}`;
    if (seenAssets.has(fingerprint)) {
      return failure("duplicate_asset", `${label} is already saved`);
    }
    if (assets.length >= 100) {
      return failure("limit_reached", "You can add up to 100 assets");
    }
    const id = newId();
    seenAssets.add(fingerprint);
    assetByKey.set(asset.key, id);
    assets.push({
      id,
      category: asset.category,
      label,
      roomId,
      lastServicedOn,
      modelNickname: trimOrNull(asset.modelNickname),
    });
  }

  const history = [...state.history];
  for (const entry of review.history) {
    const label = entry.label.trim();
    if (!label) continue;
    if (!entry.completedOn) {
      return failure(
        "invalid_action",
        `Add the date ${label} was done, or remove it from the review`,
      );
    }
    if (entry.completedOn > today) {
      return failure("future_date", "History cannot be logged in the future");
    }
    let assetId: string | null = null;
    if (entry.assetRef?.startsWith("saved:")) {
      const savedId = entry.assetRef.slice("saved:".length);
      if (!state.assets.some((asset) => asset.id === savedId)) {
        return failure("unknown_asset", "That history entry refers to a missing asset");
      }
      assetId = savedId;
    } else if (entry.assetRef?.startsWith("draft:")) {
      assetId = assetByKey.get(entry.assetRef.slice("draft:".length)) ?? null;
      if (!assetId) {
        return failure("unknown_asset", "That history entry refers to a missing asset");
      }
    }
    if (history.length >= 500) {
      return failure("limit_reached", "You can log up to 500 history entries");
    }
    history.push({
      id: newId(),
      assetId,
      label,
      completedOn: entry.completedOn,
      source: review.mode === "demo" ? "demo" : "user_reported",
      createdAt: nowIso,
    });
  }

  const availableDays = [...new Set(review.availableDays)];
  const eventLabel = review.event?.label.trim() ?? "";
  const profile = {
    homeType: trimOrNull(review.homeType),
    rooms,
    preferences: {
      ...state.profile.preferences,
      availableDays,
      goal: trimOrNull(review.goal),
      event: eventLabel ? { label: eventLabel, date: review.event?.date ?? null } : null,
    },
  };
  const parsedProfile = homeProfileSchema.safeParse(profile);
  if (!parsedProfile.success) {
    return failure(
      "invalid_action",
      parsedProfile.error.issues[0]?.message ?? "The profile details are invalid",
    );
  }

  const next: HomeState = {
    ...state,
    profile: parsedProfile.data,
    assets,
    history,
    revision: state.revision + 1,
    updatedAt: nowIso,
  };

  if (
    JSON.stringify(next.profile) === JSON.stringify(state.profile) &&
    assets.length === state.assets.length &&
    history.length === state.history.length
  ) {
    return failure("no_changes", "Add at least one home detail before saving");
  }

  const parsed = homeStateSchema.safeParse(next);
  if (!parsed.success) {
    return failure(
      "invalid_action",
      parsed.error.issues[0]?.message ?? "The home details are invalid",
    );
  }
  return { ok: true, state: parsed.data };
}
