import { z } from "zod";
import {
  assetSchema, dateOnlySchema, dayOfWeekSchema, dismissalSchema, historyEntrySchema,
  homeProfileSchema, homeStateSchema, maintenanceCategorySchema, prioritySchema,
  proposalOperationSchema, scheduleWindowSchema, taskSchema, timezoneSchema, uuidSchema,
  MAX_PROPOSAL_ACTIONS, SCHEMA_VERSION, type HomeState, type ProposalOperation,
} from "@/lib/domain/schemas";
import { todayInTimeZone } from "@/lib/domain/dates";

const snapshot = z.strictObject({
  householdId: uuidSchema, revision: z.int().nonnegative(),
  profile: homeProfileSchema.strict(), assets: z.array(assetSchema).max(100),
  history: z.array(historyEntrySchema.strict()).max(50), tasks: z.array(taskSchema).max(100),
  dismissals: z.array(dismissalSchema.strict()).max(100),
});

export const requestSchema = z.strictObject({
  operation: proposalOperationSchema, userInput: z.string().trim().max(1500),
  currentDate: dateOnlySchema, timezone: timezoneSchema, baseRevision: z.int().nonnegative(),
  snapshot,
}).refine(r => r.snapshot.revision === r.baseRevision &&
  r.timezone === r.snapshot.profile.preferences.timezone &&
  (r.operation === "generate_plan" || r.userInput.length > 0));

export type PlanRequest = z.infer<typeof requestSchema>;

// Screen all strings, including saved titles, before client submission and on the server.
const privateText = /@|https?:|www\.|\b(?:my name is|contact me|address|phone|mobile number|email|password|api key|survey|respondent|interview transcript|confidential|aadhaar|pan card|pin code)\b|\b\d{1,5}\s+[\p{L} .'-]{1,50}\s(?:road|street|avenue|lane|rd|st)\b|\b(?:flat|house|apartment|unit)\s*(?:no\.?|#)?\s*\d+/iu;

export function containsPrivateData(value: unknown): boolean {
  if (typeof value === "string") {
    if (uuidSchema.safeParse(value).success || /^\d{4}-\d\d-\d\d(?:T[\d:.+Z-]+)?$/.test(value)) return false;
    const text = value.normalize("NFKC").replace(/\p{Cf}/gu, "");
    return privateText.test(text) || /(?:\d[ ().+-]*){9,}/.test(text.replace(/\d{4}-\d\d-\d\d/g, ""));
  }
  return !!value && typeof value === "object" && Object.values(value).some(containsPrivateData);
}

export function buildPlanRequest(state: HomeState, operation: ProposalOperation, userInput: string, now = new Date()): PlanRequest {
  const { householdId, revision, profile, assets, history, tasks, dismissals } = state;
  const timezone = profile.preferences.timezone;
  const active = tasks.filter(t => t.status !== "completed");
  const completed = tasks.filter(t => t.status === "completed").slice(-10);
  const request = requestSchema.safeParse({
    operation, userInput, timezone, currentDate: todayInTimeZone(timezone, now), baseRevision: revision,
    snapshot: { householdId, revision, profile, assets, history: history.slice(-50),
      tasks: [...active, ...completed].map(t => ({ ...t, rationale: "", contextRefs: [], assumptions: [] })),
      dismissals: dismissals.slice(-100) },
  });
  if (!request.success || containsPrivateData(request.data)) throw new Error("Use a shorter, fictional household description without personal information.");
  return request.data;
}

export function validatedHome(request: PlanRequest, now: Date) {
  const { snapshot: data, currentDate, timezone } = request;
  if (todayInTimeZone(timezone, now) !== currentDate || containsPrivateData(request) ||
      data.history.some(h => h.completedOn > currentDate) ||
      data.assets.some(a => a.lastServicedOn && a.lastServicedOn > currentDate)) return null;
  const parsed = homeStateSchema.safeParse({ ...data, schemaVersion: SCHEMA_VERSION,
    updatedAt: now.toISOString(), events: [], appliedActionIds: [] });
  return parsed.success ? parsed.data : null;
}

// Gemini sees only this operation's payload. IDs, authority and diff baselines
// are assigned by the application, never returned by the model.
const reason = z.string().trim().min(1).max(240);
const explanation = {
  rationale: reason, contextRefs: z.array(z.string().min(1).max(80)).min(1).max(5),
  assumptions: z.array(reason).max(4),
};
const onboard = z.discriminatedUnion("type", [
  z.strictObject({ ...explanation, type: z.literal("add_room"), room: z.strictObject({
    name: z.string().min(1).max(60),
  }) }),
  z.strictObject({ ...explanation, type: z.literal("add_history"), history: z.strictObject({
    label: z.string().min(1).max(120), completedOn: z.string().nullable(), assetId: z.string().nullable(),
  }) }),
  z.strictObject({ ...explanation, type: z.literal("add_asset"), asset: z.strictObject({
    category: maintenanceCategorySchema, label: z.string().min(1).max(80),
    roomId: z.string().nullable(), lastServicedOn: z.string().nullable(),
  }) }),
  z.strictObject({ ...explanation, type: z.literal("update_profile"), profile: z.strictObject({
    homeType: z.string().min(1).max(60).optional(),
    preferences: z.strictObject({
      availableDays: z.array(dayOfWeekSchema).min(1).max(7).optional(),
      goal: reason.optional(),
      event: z.strictObject({ label: reason, date: z.string().nullable() }).optional(),
    }).optional(),
  }) }),
]);
const add = z.strictObject({ ...explanation, type: z.literal("add_task"), task: z.strictObject({
  title: z.string().min(2).max(120), category: maintenanceCategorySchema,
  assetId: z.string().nullable(), targetDate: z.string().nullable(),
  dueWindow: scheduleWindowSchema.nullable(), priority: prioritySchema,
}) });
const move = z.strictObject({ ...explanation, type: z.literal("update_task"),
  taskId: z.string(), patch: z.strictObject({ targetDate: z.string().nullable() }) });

export function outputSchema(operation: ProposalOperation) {
  const action = operation === "onboard" ? onboard : operation === "replan" ? move : add;
  return z.strictObject({ summary: reason, questions: z.array(reason).max(5),
    assumptions: z.array(reason).max(4),
    actions: z.array(action).max(operation === "capture_task" ? 1 : MAX_PROPOSAL_ACTIONS) });
}
export type ModelPlan = z.infer<ReturnType<typeof outputSchema>>;
