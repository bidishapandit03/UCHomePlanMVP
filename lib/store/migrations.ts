import { z } from "zod";

import { DEFAULT_TIMEZONE } from "@/lib/domain/dates";
import { createId } from "@/lib/domain/id";
import {
  SCHEMA_VERSION,
  dateOnlySchema,
  historySourceSchema,
  homePreferencesSchema,
  homeStateSchema,
  isoTimestampSchema,
  maintenanceCategorySchema,
  prioritySchema,
  roomSchema,
  scheduleWindowSchema,
  taskSourceSchema,
  taskStatusSchema,
  uuidSchema,
  type HomeProfile,
  type HomeState,
} from "@/lib/domain/schemas";

export type MigrationFailureReason =
  | "invalid"
  | "future_version"
  | "unrecognized";

export type MigrationResult =
  | { ok: true; state: HomeState; migrated: boolean }
  | { ok: false; reason: MigrationFailureReason; message: string };

const legacyProfileSchema = z.object({
  homeType: z.string().trim().min(1).max(60).nullable().optional(),
  rooms: z.array(roomSchema).default([]),
  preferences: homePreferencesSchema.partial().optional(),
});

const legacyAssetSchema = z.object({
  id: uuidSchema,
  category: maintenanceCategorySchema,
  label: z.string().trim().min(1).max(80),
  roomId: uuidSchema.nullable().optional(),
  lastServicedOn: dateOnlySchema.nullable().optional(),
  modelNickname: z.string().trim().min(1).max(80).nullable().optional(),
});

const legacyHistorySchema = z.object({
  id: uuidSchema,
  assetId: uuidSchema.nullable().optional(),
  label: z.string().trim().min(1).max(120),
  completedOn: dateOnlySchema,
  source: historySourceSchema.optional(),
  createdAt: isoTimestampSchema.optional(),
});

const legacyTaskSchema = z.object({
  id: uuidSchema,
  category: maintenanceCategorySchema,
  title: z.string().trim().min(2).max(120),
  assetId: uuidSchema.nullable().optional(),
  targetDate: dateOnlySchema.nullable().optional(),
  dueWindow: scheduleWindowSchema.nullable().optional(),
  priority: prioritySchema.optional(),
  rationale: z.string().trim().max(400).optional(),
  contextRefs: z.array(z.string().trim().min(1).max(160)).max(12).optional(),
  assumptions: z.array(z.string().trim().min(1).max(240)).max(8).optional(),
  source: taskSourceSchema.optional(),
  status: taskStatusSchema.optional(),
  lockedDate: z.boolean().optional(),
  completedAt: isoTimestampSchema.nullable().optional(),
  createdAt: isoTimestampSchema.optional(),
  updatedAt: isoTimestampSchema.optional(),
});

const legacyV0Schema = z
  .object({
    schemaVersion: z.literal(0).optional(),
    profile: legacyProfileSchema,
    assets: z.array(legacyAssetSchema).default([]),
    history: z.array(legacyHistorySchema).default([]),
    tasks: z.array(legacyTaskSchema).default([]),
  })
  .passthrough();

export function createDefaultProfile(
  timezone: string = DEFAULT_TIMEZONE,
): HomeProfile {
  return {
    homeType: null,
    rooms: [],
    preferences: {
      availableDays: [],
      timezone,
      goal: null,
      event: null,
    },
  };
}

export function createEmptyHomeState(
  now: Date = new Date(),
  timezone: string = DEFAULT_TIMEZONE,
): HomeState {
  return {
    householdId: createId(),
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    profile: createDefaultProfile(timezone),
    assets: [],
    history: [],
    tasks: [],
    dismissals: [],
    appliedActionIds: [],
    events: [],
    updatedAt: now.toISOString(),
  };
}

function migrateLegacyV0(
  raw: z.infer<typeof legacyV0Schema>,
  now: Date,
): HomeState {
  const nowIso = now.toISOString();
  const preferences: HomeProfile["preferences"] = {
    availableDays: raw.profile.preferences?.availableDays ?? [],
    timezone: raw.profile.preferences?.timezone ?? DEFAULT_TIMEZONE,
    goal: raw.profile.preferences?.goal ?? null,
    event: raw.profile.preferences?.event ?? null,
  };
  const roomIds = new Set(raw.profile.rooms.map((room) => room.id));

  const assets = raw.assets.map((asset) => ({
    id: asset.id,
    category: asset.category,
    label: asset.label,
    roomId: asset.roomId && roomIds.has(asset.roomId) ? asset.roomId : null,
    lastServicedOn: asset.lastServicedOn ?? null,
    modelNickname: asset.modelNickname ?? null,
  }));
  const assetIds = new Set(assets.map((asset) => asset.id));

  return {
    householdId: createId(),
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    profile: {
      homeType: raw.profile.homeType ?? null,
      rooms: raw.profile.rooms,
      preferences,
    },
    assets,
    history: raw.history.map((entry) => ({
      id: entry.id,
      assetId:
        entry.assetId && assetIds.has(entry.assetId) ? entry.assetId : null,
      label: entry.label,
      completedOn: entry.completedOn,
      source: entry.source ?? "user_reported",
      createdAt: entry.createdAt ?? nowIso,
    })),
    tasks: raw.tasks.map((task) => {
      const status =
        task.status ?? (task.completedAt ? "completed" : "planned");
      const completedAt =
        status === "completed" ? (task.completedAt ?? nowIso) : null;
      const createdAt = task.createdAt ?? nowIso;

      return {
        id: task.id,
        category: task.category,
        title: task.title,
        assetId:
          task.assetId && assetIds.has(task.assetId) ? task.assetId : null,
        targetDate: task.targetDate ?? null,
        dueWindow: task.dueWindow ?? null,
        priority: task.priority ?? "medium",
        rationale: task.rationale ?? "",
        contextRefs: task.contextRefs ?? [],
        assumptions: task.assumptions ?? [],
        source: task.source ?? "manual",
        status,
        lockedDate: task.targetDate ? (task.lockedDate ?? false) : false,
        completedAt,
        createdAt,
        updatedAt: task.updatedAt ?? createdAt,
      };
    }),
    dismissals: [],
    appliedActionIds: [],
    events: [],
    updatedAt: nowIso,
  };
}

export function migrateHomeState(
  raw: unknown,
  options: { now?: Date } = {},
): MigrationResult {
  const now = options.now ?? new Date();

  if (raw === null || typeof raw !== "object") {
    return {
      ok: false,
      reason: "invalid",
      message: "Stored data is not an object",
    };
  }

  const version = (raw as { schemaVersion?: unknown }).schemaVersion;

  if (version === SCHEMA_VERSION || version === 1) {
    const parsed = homeStateSchema.safeParse(version === 1
      ? { ...raw, schemaVersion: SCHEMA_VERSION, householdId: createId() }
      : raw);
    if (!parsed.success) {
      return {
        ok: false,
        reason: "invalid",
        message:
          parsed.error.issues[0]?.message ?? "Stored data is invalid",
      };
    }
    return { ok: true, state: parsed.data, migrated: version === 1 };
  }

  if (typeof version === "number" && version > SCHEMA_VERSION) {
    return {
      ok: false,
      reason: "future_version",
      message: "This browser holds data from a newer app version",
    };
  }

  if (version === 0 || version === undefined) {
    const parsed = legacyV0Schema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        reason: "unrecognized",
        message:
          parsed.error.issues[0]?.message ?? "Stored data cannot be migrated",
      };
    }

    const migrated = migrateLegacyV0(parsed.data, now);
    const validated = homeStateSchema.safeParse(migrated);
    if (!validated.success) {
      return {
        ok: false,
        reason: "invalid",
        message:
          validated.error.issues[0]?.message ??
          "Migrated data failed validation",
      };
    }

    return { ok: true, state: validated.data, migrated: true };
  }

  return {
    ok: false,
    reason: "unrecognized",
    message: "Stored data uses an unknown version",
  };
}
