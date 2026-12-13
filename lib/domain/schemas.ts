import { z } from "zod";

import { DEFAULT_TIMEZONE, isValidDateOnly, isValidTimeZone } from "./dates";
import { taskFingerprintFromTask } from "./fingerprint";

export const SCHEMA_VERSION = 2;
export const MAX_PROPOSAL_ACTIONS = 8;
// Onboarding extracts rooms, appliances and profile facts in one pass, so it
// legitimately needs more entries than a review-sized 90-day plan.
export const MAX_ONBOARD_ACTIONS = 20;
export const MAX_APPLIED_ACTION_IDS = 500;
export const MAX_EVENTS = 200;

export const isoTimestampSchema = z.iso.datetime({ offset: true });

export const dateOnlySchema = z
  .string()
  .refine(isValidDateOnly, "Use a valid calendar date in YYYY-MM-DD format");

export const timezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(isValidTimeZone, "Use a valid IANA timezone");

export const uuidSchema = z.uuid();

export const maintenanceCategorySchema = z.enum([
  "air_conditioner",
  "water_purifier",
  "refrigerator",
  "washing_machine",
  "microwave",
  "geyser",
  "fan",
  "electrical",
  "plumbing",
  "cleaning",
  "pest_control",
  "other",
]);

export const prioritySchema = z.enum(["low", "medium", "high"]);
export const taskStatusSchema = z.enum(["planned", "deferred", "completed"]);
export const taskSourceSchema = z.enum(["manual", "ai", "demo"]);
export const historySourceSchema = z.enum(["user_reported", "demo"]);
export const scheduleWindowSchema = z.enum([
  "morning",
  "afternoon",
  "evening",
]);
export const dayOfWeekSchema = z.enum([
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
]);
export const proposalModeSchema = z.enum(["live", "demo"]);
export const proposalOperationSchema = z.enum([
  "onboard",
  "generate_plan",
  "capture_task",
  "replan",
]);

const contextRefsSchema = z.array(z.string().trim().min(1).max(160)).max(12);
const assumptionsSchema = z.array(z.string().trim().min(1).max(240)).max(8);
const questionsSchema = z.array(z.string().trim().min(1).max(240)).max(5);

function hasUniqueValues(values: string[]): boolean {
  return new Set(values).size === values.length;
}

export const roomSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1).max(60),
});

const availableDaysSchema = z
  .array(dayOfWeekSchema)
  .max(7)
  .refine(hasUniqueValues, "Days must be unique");

export const homeEventSchema = z.object({
  label: z.string().trim().min(1).max(120),
  date: dateOnlySchema.nullable(),
});

export const homePreferencesSchema = z.object({
  availableDays: availableDaysSchema,
  timezone: timezoneSchema.default(DEFAULT_TIMEZONE),
  goal: z.string().trim().min(1).max(200).nullable(),
  event: homeEventSchema.nullable(),
});

export const homeProfileSchema = z.object({
  homeType: z.string().trim().min(1).max(60).nullable(),
  rooms: z
    .array(roomSchema)
    .max(30)
    .refine(
      (rooms) => hasUniqueValues(rooms.map((room) => room.id)),
      "Room IDs must be unique",
    )
    .refine(
      (rooms) =>
        hasUniqueValues(
          rooms.map((room) => room.name.trim().toLowerCase()),
        ),
      "Room names must be unique",
    ),
  preferences: homePreferencesSchema,
});

export const assetDraftSchema = z.strictObject({
  category: maintenanceCategorySchema,
  label: z.string().trim().min(1).max(80),
  roomId: uuidSchema.nullable(),
  lastServicedOn: dateOnlySchema.nullable(),
  modelNickname: z.string().trim().min(1).max(80).nullable(),
});

export const assetSchema = assetDraftSchema.extend({
  id: uuidSchema,
});

export const historyDraftSchema = z.object({
  assetId: uuidSchema.nullable(),
  label: z.string().trim().min(1).max(120),
  completedOn: dateOnlySchema,
});

export const historyEntrySchema = historyDraftSchema.extend({
  id: uuidSchema,
  source: historySourceSchema,
  createdAt: isoTimestampSchema,
});

export const taskDraftSchema = z.strictObject({
  category: maintenanceCategorySchema,
  title: z.string().trim().min(2).max(120),
  assetId: uuidSchema.nullable(),
  targetDate: dateOnlySchema.nullable(),
  dueWindow: scheduleWindowSchema.nullable(),
  priority: prioritySchema,
});

export const taskSchema = taskDraftSchema.extend({
  id: uuidSchema,
  rationale: z.string().trim().max(400),
  contextRefs: contextRefsSchema,
  assumptions: assumptionsSchema,
  source: taskSourceSchema,
  status: taskStatusSchema,
  lockedDate: z.boolean(),
  completedAt: isoTimestampSchema.nullable(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
});

export const dismissalSchema = z.object({
  fingerprint: z.string().trim().min(1).max(160),
  contextFingerprint: z.string().trim().min(1).max(160),
  dismissedAt: isoTimestampSchema,
});

export const localEventSchema = z.object({
  id: uuidSchema,
  name: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9_]+$/, "Use snake_case event names"),
  at: isoTimestampSchema,
  metadata: z
    .record(
      z.string().max(40),
      z.union([
        z.string().max(200),
        z.number(),
        z.boolean(),
        z.null(),
      ]),
    )
    .default({}),
});

export const homeStateSchema = z
  .strictObject({
    householdId: uuidSchema,
    schemaVersion: z.literal(SCHEMA_VERSION),
    revision: z.number().int().min(0),
    profile: homeProfileSchema,
    assets: z
      .array(assetSchema)
      .max(100)
      .refine(
        (assets) => hasUniqueValues(assets.map((asset) => asset.id)),
        "Asset IDs must be unique",
      ),
    history: z
      .array(historyEntrySchema)
      .max(500)
      .refine(
        (entries) => hasUniqueValues(entries.map((entry) => entry.id)),
        "History IDs must be unique",
      ),
    tasks: z
      .array(taskSchema)
      .max(500)
      .refine(
        (tasks) => hasUniqueValues(tasks.map((task) => task.id)),
        "Task IDs must be unique",
      ),
    dismissals: z.array(dismissalSchema).max(300),
    appliedActionIds: z
      .array(z.string().trim().min(1).max(120))
      .max(MAX_APPLIED_ACTION_IDS),
    events: z.array(localEventSchema).max(MAX_EVENTS),
    updatedAt: isoTimestampSchema,
  })
  .superRefine((state, ctx) => {
    const roomIds = new Set(state.profile.rooms.map((room) => room.id));
    const assetIds = new Set(state.assets.map((asset) => asset.id));

    for (const [index, asset] of state.assets.entries()) {
      if (asset.roomId && !roomIds.has(asset.roomId)) {
        ctx.addIssue({
          code: "custom",
          path: ["assets", index, "roomId"],
          message: "Asset references an unknown room",
        });
      }
    }

    for (const [index, entry] of state.history.entries()) {
      if (entry.assetId && !assetIds.has(entry.assetId)) {
        ctx.addIssue({
          code: "custom",
          path: ["history", index, "assetId"],
          message: "History references an unknown asset",
        });
      }
    }

    const active = new Set<string>();
    for (const [index, task] of state.tasks.entries()) {
      if (task.status !== "completed") {
        const key = taskFingerprintFromTask(task);
        if (active.has(key)) ctx.addIssue({ code: "custom", path: ["tasks", index], message: "Duplicate active task" });
        active.add(key);
      }
      if (task.assetId && !assetIds.has(task.assetId)) {
        ctx.addIssue({
          code: "custom",
          path: ["tasks", index, "assetId"],
          message: "Task references an unknown asset",
        });
      }
      if (task.status === "completed" && !task.completedAt) {
        ctx.addIssue({
          code: "custom",
          path: ["tasks", index, "completedAt"],
          message: "Completed tasks need a completion timestamp",
        });
      }
      if (task.status !== "completed" && task.completedAt) {
        ctx.addIssue({
          code: "custom",
          path: ["tasks", index, "completedAt"],
          message: "Only completed tasks carry a completion timestamp",
        });
      }
      if (task.lockedDate && !task.targetDate) {
        ctx.addIssue({
          code: "custom",
          path: ["tasks", index, "lockedDate"],
          message: "A task needs a date before its date can be locked",
        });
      }
    }
  });

export const actionBaseSchema = z.strictObject({
  actionId: uuidSchema,
  rationale: z.string().trim().min(1).max(400),
  contextRefs: contextRefsSchema.default([]),
  assumptions: assumptionsSchema.default([]),
});

const profilePatchSchema = z
  .strictObject({
    homeType: z.string().trim().min(1).max(60).nullable().optional(),
    preferences: z
      .strictObject({
        availableDays: availableDaysSchema.optional(),
        timezone: timezoneSchema.optional(),
        goal: z.string().trim().min(1).max(200).nullable().optional(),
        event: homeEventSchema.nullable().optional(),
      })
      .optional(),
  })
  .refine(
    (patch) => patch.homeType !== undefined || patch.preferences !== undefined,
    "Profile updates need at least one field",
  );

export const addAssetActionSchema = actionBaseSchema.extend({
  type: z.literal("add_asset"),
  asset: assetDraftSchema,
});

export const updateProfileActionSchema = actionBaseSchema.extend({
  type: z.literal("update_profile"),
  profile: profilePatchSchema,
});

export const addRoomActionSchema = actionBaseSchema.extend({
  type: z.literal("add_room"),
  room: z.strictObject({
    name: z.string().trim().min(1).max(60),
  }),
});

export const addHistoryActionSchema = actionBaseSchema.extend({
  type: z.literal("add_history"),
  history: historyDraftSchema.strict(),
});

export const addTaskActionSchema = actionBaseSchema.extend({
  type: z.literal("add_task"),
  task: taskDraftSchema,
});

export const updateTaskPatchSchema = z
  .strictObject({
    category: maintenanceCategorySchema.optional(),
    title: z.string().trim().min(2).max(120).optional(),
    assetId: uuidSchema.nullable().optional(),
    targetDate: dateOnlySchema.nullable().optional(),
    dueWindow: scheduleWindowSchema.nullable().optional(),
    priority: prioritySchema.optional(),
  })
  .refine(
    (patch) => Object.values(patch).some((value) => value !== undefined),
    "Task updates need at least one field",
  );

export const updateTaskActionSchema = actionBaseSchema.extend({
  type: z.literal("update_task"),
  taskId: uuidSchema,
  previousTargetDate: dateOnlySchema.nullable().optional(),
  patch: updateTaskPatchSchema,
});

export const noActionSchema = actionBaseSchema.extend({
  type: z.literal("no_action"),
  note: z.string().trim().max(240).optional(),
});

export const proposalActionSchema = z.discriminatedUnion("type", [
  addRoomActionSchema,
  addHistoryActionSchema,
  addAssetActionSchema,
  updateProfileActionSchema,
  addTaskActionSchema,
  updateTaskActionSchema,
  noActionSchema,
]);

export const proposalResponseSchema = z.object({
  householdId: uuidSchema,
  proposalId: uuidSchema,
  baseRevision: z.number().int().min(0),
  mode: proposalModeSchema,
  operation: proposalOperationSchema,
  summary: z.string().trim().min(1).max(500),
  questions: questionsSchema.default([]),
  actions: z.array(proposalActionSchema).max(MAX_ONBOARD_ACTIONS).refine(
    actions => hasUniqueValues(actions.map(a => a.actionId)),
    "Action IDs must be unique",
  ).refine(
    actions => hasUniqueValues(actions.flatMap(a => a.type === "update_task" ? [a.taskId] : [])),
    "Combine changes to the same task into one action",
  ),
  assumptions: assumptionsSchema.default([]),
});

export const blockedActionSchema = z.object({
  code: z.string().trim().min(1).max(60),
  message: z.string().trim().min(1).max(240),
});

export const pendingProposalSchema = proposalResponseSchema.strict().extend({
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  blockedActions: z.record(z.string(), blockedActionSchema).optional(),
});

export const proposalsByOperationSchema = z.strictObject({
  onboard: pendingProposalSchema.optional(),
  generate_plan: pendingProposalSchema.optional(),
  capture_task: pendingProposalSchema.optional(),
  replan: pendingProposalSchema.optional(),
});

export const pendingProposalsStateSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    proposalsByOperation: proposalsByOperationSchema,
    updatedAt: isoTimestampSchema,
  })
  .superRefine((pending, ctx) => {
    const ids = new Set<string>();
    for (const [operation, proposal] of Object.entries(
      pending.proposalsByOperation,
    )) {
      if (!proposal) continue;
      if (proposal.operation !== operation) {
        ctx.addIssue({
          code: "custom",
          path: ["proposalsByOperation", operation, "operation"],
          message: "Proposal operation must match its storage slot",
        });
      }
      if (proposal.actions.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["proposalsByOperation", operation, "actions"],
          message: "Pending proposals need at least one action",
        });
      }

      for (const id of [proposal.proposalId, ...proposal.actions.map(a => a.actionId)]) {
        if (ids.has(id)) ctx.addIssue({ code: "custom", message: "Duplicate proposal or action ID" });
        ids.add(id);
      }
    }
  });

export type MaintenanceCategory = z.infer<typeof maintenanceCategorySchema>;
export type Priority = z.infer<typeof prioritySchema>;
export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type TaskSource = z.infer<typeof taskSourceSchema>;
export type HistorySource = z.infer<typeof historySourceSchema>;
export type ScheduleWindow = z.infer<typeof scheduleWindowSchema>;
export type DayOfWeek = z.infer<typeof dayOfWeekSchema>;
export type ProposalMode = z.infer<typeof proposalModeSchema>;
export type ProposalOperation = z.infer<typeof proposalOperationSchema>;
export type Room = z.infer<typeof roomSchema>;
export type HomeEvent = z.infer<typeof homeEventSchema>;
export type HomePreferences = z.infer<typeof homePreferencesSchema>;
export type HomeProfile = z.infer<typeof homeProfileSchema>;
export type AssetDraft = z.infer<typeof assetDraftSchema>;
export type Asset = z.infer<typeof assetSchema>;
export type HistoryDraft = z.infer<typeof historyDraftSchema>;
export type HistoryEntry = z.infer<typeof historyEntrySchema>;
export type TaskDraft = z.infer<typeof taskDraftSchema>;
export type Task = z.infer<typeof taskSchema>;
export type Dismissal = z.infer<typeof dismissalSchema>;
export type LocalEvent = z.infer<typeof localEventSchema>;
export type HomeState = z.infer<typeof homeStateSchema>;
export type ProposalAction = z.infer<typeof proposalActionSchema>;
export type AddAssetAction = z.infer<typeof addAssetActionSchema>;
export type AddRoomAction = z.infer<typeof addRoomActionSchema>;
export type AddHistoryAction = z.infer<typeof addHistoryActionSchema>;
export type UpdateProfileAction = z.infer<typeof updateProfileActionSchema>;
export type AddTaskAction = z.infer<typeof addTaskActionSchema>;
export type UpdateTaskAction = z.infer<typeof updateTaskActionSchema>;
export type UpdateTaskPatch = z.infer<typeof updateTaskPatchSchema>;
export type NoAction = z.infer<typeof noActionSchema>;
export type ProposalResponse = z.infer<typeof proposalResponseSchema>;
export type BlockedAction = z.infer<typeof blockedActionSchema>;
export type PendingProposal = z.infer<typeof pendingProposalSchema>;
export type ProposalsByOperation = z.infer<typeof proposalsByOperationSchema>;
export type PendingProposalsState = z.infer<
  typeof pendingProposalsStateSchema
>;
