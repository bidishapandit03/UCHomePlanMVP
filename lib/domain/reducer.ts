import { isWithinPlanHorizon, todayInTimeZone } from "./dates";
import {
  isActionDismissed,
  normalizeText,
  taskFingerprint,
  taskFingerprintFromTask,
} from "./fingerprint";
import { createId } from "./id";
import {
  MAX_APPLIED_ACTION_IDS,
  SCHEMA_VERSION,
  type AssetDraft,
  type Dismissal,
  type HistoryDraft,
  type HomePreferences,
  type HomeProfile,
  type HomeState,
  type ProposalAction,
  type ProposalResponse,
  type Task,
  type TaskDraft,
  type UpdateTaskPatch,
  homeProfileSchema,
  homeStateSchema,
  proposalResponseSchema,
} from "./schemas";

export type ReduceErrorCode =
  | "invalid_action"
  | "invalid_state"
  | "unknown_room"
  | "unknown_asset"
  | "unknown_history"
  | "unknown_task"
  | "unknown_proposal_action"
  | "duplicate_room"
  | "duplicate_asset"
  | "duplicate_task"
  | "completed_immutable"
  | "already_completed"
  | "locked_date"
  | "stale_proposal"
  | "already_applied"
  | "dismissed"
  | "future_date"
  | "out_of_horizon"
  | "limit_reached"
  | "no_changes";

export type ReduceFailure = {
  ok: false;
  code: ReduceErrorCode;
  message: string;
};

export type ReduceResult =
  | { ok: true; state: HomeState }
  | ReduceFailure;

export type MutationContext = {
  now?: Date;
  newId?: () => string;
};

export type ProfilePatch = {
  homeType?: string | null;
  preferences?: Partial<HomePreferences>;
};

export type ManualTaskDraft = TaskDraft & {
  rationale?: string;
  assumptions?: string[];
};

export type ManualTaskPatch = UpdateTaskPatch & {
  rationale?: string;
};

export type ManualAction =
  | { type: "profile.update"; patch: ProfilePatch }
  | { type: "room.add"; name: string }
  | { type: "room.rename"; roomId: string; name: string }
  | { type: "room.remove"; roomId: string }
  | { type: "asset.add"; asset: AssetDraft }
  | { type: "asset.update"; assetId: string; patch: Partial<AssetDraft> }
  | { type: "asset.remove"; assetId: string }
  | { type: "history.add"; entry: HistoryDraft }
  | { type: "history.update"; entryId: string; patch: Partial<HistoryDraft> }
  | { type: "history.remove"; entryId: string }
  | { type: "task.add"; task: ManualTaskDraft }
  | { type: "task.update"; taskId: string; patch: ManualTaskPatch }
  | { type: "task.complete"; taskId: string }
  | { type: "task.defer"; taskId: string; targetDate: string | null }
  | { type: "task.lock"; taskId: string; locked: boolean }
  | { type: "task.delete"; taskId: string }
  | {
      type: "proposal.apply";
      proposal: ProposalResponse;
      actionId: string;
    }
  | { type: "dismissal.add"; dismissal: Dismissal };

export type ProposalActionCheck =
  | { ok: true }
  | { ok: false; code: ReduceErrorCode; message: string };

type ResolvedContext = {
  nowIso: string;
  newId: () => string;
};

function resolveContext(context: MutationContext): ResolvedContext {
  return {
    nowIso: (context.now ?? new Date()).toISOString(),
    newId: context.newId ?? createId,
  };
}

function failure(code: ReduceErrorCode, message: string): ReduceFailure {
  return { ok: false, code, message };
}

function isActiveTask(task: Task): boolean {
  return task.status === "planned" || task.status === "deferred";
}

function hasDuplicateActiveTask(
  state: HomeState,
  candidate: Pick<Task, "category" | "title" | "assetId">,
  excludeTaskId?: string,
): boolean {
  const fingerprint = taskFingerprint({
    category: candidate.category,
    title: candidate.title,
    assetId: candidate.assetId,
  });

  return state.tasks.some(
    (task) =>
      task.id !== excludeTaskId &&
      isActiveTask(task) &&
      taskFingerprintFromTask(task) === fingerprint,
  );
}

function hasDuplicateAsset(
  state: HomeState,
  candidate: Pick<AssetDraft, "category" | "label">,
  excludeAssetId?: string,
): boolean {
  const normalizedLabel = normalizeText(candidate.label);

  return state.assets.some(
    (asset) =>
      asset.id !== excludeAssetId &&
      asset.category === candidate.category &&
      normalizeText(asset.label) === normalizedLabel,
  );
}

function appendAppliedAction(
  state: HomeState,
  actionId: string,
): string[] {
  return [...state.appliedActionIds, actionId].slice(
    -MAX_APPLIED_ACTION_IDS,
  );
}

function commit(
  state: HomeState,
  context: ResolvedContext,
  changes: Omit<HomeState, "schemaVersion" | "revision" | "updatedAt">,
): ReduceResult {
  const next: HomeState = {
    ...changes,
    schemaVersion: SCHEMA_VERSION,
    revision: state.revision + 1,
    updatedAt: context.nowIso,
  };

  const parsed = homeStateSchema.safeParse(next);
  if (!parsed.success) {
    return failure(
      "invalid_state",
      parsed.error.issues[0]?.message ?? "The resulting state is invalid",
    );
  }

  return { ok: true, state: parsed.data };
}

function applyTaskPatch(
  task: Task,
  patch: ManualTaskPatch,
  nowIso: string,
): Task {
  return {
    ...task,
    ...(patch.category !== undefined ? { category: patch.category } : {}),
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    assetId: patch.assetId === undefined ? task.assetId : patch.assetId,
    ...(patch.targetDate !== undefined
      ? { targetDate: patch.targetDate }
      : {}),
    ...(patch.dueWindow !== undefined
      ? { dueWindow: patch.dueWindow }
      : {}),
    ...(patch.priority !== undefined
      ? { priority: patch.priority }
      : {}),
    ...(patch.rationale !== undefined
      ? { rationale: patch.rationale }
      : {}),
    updatedAt: nowIso,
  };
}

function checkTaskDate(
  targetDate: string | null,
  today: string,
  options: { requireHorizon: boolean },
): ProposalActionCheck {
  if (!targetDate) return { ok: true };
  if (targetDate < today) {
    return failure("future_date", "Choose a target date that is not in the past");
  }
  if (options.requireHorizon && !isWithinPlanHorizon(targetDate, today)) {
    return failure(
      "out_of_horizon",
      "Plan suggestions must fall within the next 90 days",
    );
  }
  return { ok: true };
}

function checkOperationScope(
  proposal: ProposalResponse,
  action: ProposalAction,
): ProposalActionCheck {
  if (action.type === "no_action") return { ok: true };

  if (proposal.operation === "onboard") {
    if (
      action.type === "add_asset" ||
      action.type === "add_room" ||
      action.type === "add_history" ||
      action.type === "update_profile"
    ) {
      return { ok: true };
    }
    return failure(
      "invalid_action",
      "Onboarding proposals may only add rooms, assets or history, or update the profile",
    );
  }

  if (action.type === "add_task" || action.type === "update_task") {
    return { ok: true };
  }

  return failure(
    "invalid_action",
    "Planning proposals may only add or update tasks",
  );
}

export function validateActionAgainstState(
  state: HomeState,
  action: ProposalAction,
  today: string,
  options: { requireHorizon: boolean },
): ProposalActionCheck {
  if (isActionDismissed(state, action)) {
    return failure("dismissed", "This suggestion was dismissed for the current context");
  }
  switch (action.type) {
    case "no_action":
      return { ok: true };

    case "add_room": {
      const name = action.room.name.trim();
      if (!name) {
        return failure("invalid_action", "Room name cannot be empty");
      }
      if (
        state.profile.rooms.some(
          (room) => normalizeText(room.name) === normalizeText(name),
        )
      ) {
        return failure("duplicate_room", "A room with that name already exists");
      }
      if (state.profile.rooms.length >= 30) {
        return failure("limit_reached", "You can add up to 30 rooms");
      }
      return { ok: true };
    }

    case "add_history": {
      if (action.history.completedOn > today) {
        return failure(
          "future_date",
          "A past service date cannot be in the future",
        );
      }
      if (
        action.history.assetId &&
        !state.assets.some((asset) => asset.id === action.history.assetId)
      ) {
        return failure("unknown_asset", "The proposed asset does not exist");
      }
      if (state.history.length >= 500) {
        return failure("limit_reached", "You can log up to 500 history entries");
      }
      return { ok: true };
    }

    case "add_asset": {
      if (action.asset.roomId) {
        const roomExists = state.profile.rooms.some(
          (room) => room.id === action.asset.roomId,
        );
        if (!roomExists) {
          return failure("unknown_room", "The proposed room does not exist");
        }
      }
      if (
        action.asset.lastServicedOn &&
        action.asset.lastServicedOn > today
      ) {
        return failure(
          "future_date",
          "A past service date cannot be in the future",
        );
      }
      if (hasDuplicateAsset(state, action.asset)) {
        return failure("duplicate_asset", "That asset is already saved");
      }
      return { ok: true };
    }

    case "update_profile": {
      const profile = applyProfilePatch(state.profile, action.profile);
      const parsed = homeProfileSchema.safeParse(profile);
      if (!parsed.success) {
        return failure(
          "invalid_action",
          parsed.error.issues[0]?.message ?? "The profile update is invalid",
        );
      }
      return { ok: true };
    }

    case "add_task": {
      if (action.task.assetId) {
        const assetExists = state.assets.some(
          (asset) => asset.id === action.task.assetId,
        );
        if (!assetExists) {
          return failure("unknown_asset", "The proposed asset does not exist");
        }
      }

      const dateCheck = checkTaskDate(action.task.targetDate, today, options);
      if (!dateCheck.ok) return dateCheck;

      if (hasDuplicateActiveTask(state, action.task)) {
        return failure("duplicate_task", "That task is already active");
      }

      return { ok: true };
    }

    case "update_task": {
      const task = state.tasks.find((item) => item.id === action.taskId);
      if (!task) {
        return failure("unknown_task", "The proposed task does not exist");
      }
      if (action.previousTargetDate !== undefined && action.previousTargetDate !== task.targetDate) {
        return failure("stale_proposal", "The original task date changed");
      }
      if (task.status === "completed") {
        return failure(
          "completed_immutable",
          "Completed tasks cannot be changed by suggestions",
        );
      }

      const nextAssetId =
        action.patch.assetId === undefined
          ? task.assetId
          : action.patch.assetId;
      if (
        nextAssetId &&
        !state.assets.some((asset) => asset.id === nextAssetId)
      ) {
        return failure("unknown_asset", "The proposed asset does not exist");
      }

      if (
        action.patch.targetDate !== undefined &&
        action.patch.targetDate !== task.targetDate
      ) {
        if (task.lockedDate) {
          return failure(
            "locked_date",
            "This task's date is locked. Unlock it before changing the date",
          );
        }
        const dateCheck = checkTaskDate(
          action.patch.targetDate,
          today,
          options,
        );
        if (!dateCheck.ok) return dateCheck;
      }

      const candidate = {
        ...task,
        ...action.patch,
        title: action.patch.title ?? task.title,
        category: action.patch.category ?? task.category,
        assetId: nextAssetId,
      };

      if (
        hasDuplicateActiveTask(state, candidate, task.id)
      ) {
        return failure("duplicate_task", "That task is already active");
      }

      return { ok: true };
    }
  }
}

export function validateActionForProposal(
  state: HomeState,
  proposal: ProposalResponse,
  action: ProposalAction,
  today: string,
): ProposalActionCheck {
  if (proposal.householdId !== state.householdId || proposal.baseRevision !== state.revision) {
    return failure(
      "stale_proposal",
      "Your home changed since this suggestion was created. Refresh suggestions",
    );
  }

  return validateActionForRebase(state, proposal, action, today);
}

export function validateActionForRebase(
  state: HomeState,
  proposal: ProposalResponse,
  action: ProposalAction,
  today: string,
): ProposalActionCheck {
  const scope = checkOperationScope(proposal, action);
  if (!scope.ok) return scope;

  return validateActionAgainstState(state, action, today, {
    requireHorizon: true,
  });
}

function applyProfilePatch(
  profile: HomeProfile,
  patch: ProfilePatch,
): HomeProfile {
  return {
    ...profile,
    homeType:
      patch.homeType === undefined ? profile.homeType : patch.homeType,
    preferences: {
      ...profile.preferences,
      ...(patch.preferences ?? {}),
    },
  };
}

export function reduceHomeState(
  state: HomeState,
  action: ManualAction,
  context: MutationContext = {},
): ReduceResult {
  const resolved = resolveContext(context);
  const today = todayInTimeZone(
    state.profile.preferences.timezone,
    context.now ?? new Date(),
  );
  const { nowIso, newId } = resolved;

  switch (action.type) {
    case "profile.update": {
      const profile = applyProfilePatch(state.profile, action.patch);
      const parsed = homeProfileSchema.safeParse(profile);
      if (!parsed.success) {
        return failure(
          "invalid_action",
          parsed.error.issues[0]?.message ?? "The profile update is invalid",
        );
      }
      if (JSON.stringify(parsed.data) === JSON.stringify(state.profile)) {
        return failure("no_changes", "The profile already matches");
      }
      return commit(state, resolved, { ...state, profile: parsed.data });
    }

    case "room.add": {
      const name = action.name.trim();
      if (!name) {
        return failure("invalid_action", "Room name cannot be empty");
      }
      if (
        state.profile.rooms.some(
          (room) => normalizeText(room.name) === normalizeText(name),
        )
      ) {
        return failure("duplicate_room", "A room with that name already exists");
      }
      if (state.profile.rooms.length >= 30) {
        return failure("limit_reached", "You can add up to 30 rooms");
      }
      return commit(state, resolved, {
        ...state,
        profile: {
          ...state.profile,
          rooms: [
            ...state.profile.rooms,
            { id: newId(), name },
          ],
        },
      });
    }

    case "room.rename": {
      const room = state.profile.rooms.find(
        (item) => item.id === action.roomId,
      );
      if (!room) {
        return failure("unknown_room", "That room does not exist");
      }
      const name = action.name.trim();
      if (!name) {
        return failure("invalid_action", "Room name cannot be empty");
      }
      if (
        state.profile.rooms.some(
          (item) =>
            item.id !== action.roomId &&
            normalizeText(item.name) === normalizeText(name),
        )
      ) {
        return failure("duplicate_room", "A room with that name already exists");
      }
      return commit(state, resolved, {
        ...state,
        profile: {
          ...state.profile,
          rooms: state.profile.rooms.map((item) =>
            item.id === action.roomId ? { ...item, name } : item,
          ),
        },
      });
    }

    case "room.remove": {
      const exists = state.profile.rooms.some(
        (room) => room.id === action.roomId,
      );
      if (!exists) {
        return failure("unknown_room", "That room does not exist");
      }
      return commit(state, resolved, {
        ...state,
        profile: {
          ...state.profile,
          rooms: state.profile.rooms.filter(
            (room) => room.id !== action.roomId,
          ),
        },
        assets: state.assets.map((asset) =>
          asset.roomId === action.roomId
            ? { ...asset, roomId: null }
            : asset,
        ),
      });
    }

    case "asset.add": {
      if (action.asset.roomId) {
        const roomExists = state.profile.rooms.some(
          (room) => room.id === action.asset.roomId,
        );
        if (!roomExists) {
          return failure("unknown_room", "That room does not exist");
        }
      }
      if (
        action.asset.lastServicedOn &&
        action.asset.lastServicedOn > today
      ) {
        return failure(
          "future_date",
          "A past service date cannot be in the future",
        );
      }
      if (hasDuplicateAsset(state, action.asset)) {
        return failure("duplicate_asset", "That asset is already saved");
      }
      if (state.assets.length >= 100) {
        return failure("limit_reached", "You can add up to 100 assets");
      }
      return commit(state, resolved, {
        ...state,
        assets: [
          ...state.assets,
          {
            ...action.asset,
            id: newId(),
          },
        ],
      });
    }

    case "asset.update": {
      const asset = state.assets.find((item) => item.id === action.assetId);
      if (!asset) {
        return failure("unknown_asset", "That asset does not exist");
      }
      const nextAsset = { ...asset, ...action.patch, id: asset.id };
      if (nextAsset.roomId) {
        const roomExists = state.profile.rooms.some(
          (room) => room.id === nextAsset.roomId,
        );
        if (!roomExists) {
          return failure("unknown_room", "That room does not exist");
        }
      }
      if (nextAsset.lastServicedOn && nextAsset.lastServicedOn > today) {
        return failure(
          "future_date",
          "A past service date cannot be in the future",
        );
      }
      if (hasDuplicateAsset(state, nextAsset, asset.id)) {
        return failure("duplicate_asset", "That asset is already saved");
      }
      return commit(state, resolved, {
        ...state,
        assets: state.assets.map((item) =>
          item.id === asset.id ? nextAsset : item,
        ),
      });
    }

    case "asset.remove": {
      const exists = state.assets.some(
        (asset) => asset.id === action.assetId,
      );
      if (!exists) {
        return failure("unknown_asset", "That asset does not exist");
      }
      return commit(state, resolved, {
        ...state,
        assets: state.assets.filter((asset) => asset.id !== action.assetId),
        history: state.history.map((entry) =>
          entry.assetId === action.assetId
            ? { ...entry, assetId: null }
            : entry,
        ),
        tasks: state.tasks.map((task) =>
          task.assetId === action.assetId
            ? { ...task, assetId: null, updatedAt: nowIso }
            : task,
        ),
      });
    }

    case "history.add": {
      if (action.entry.assetId) {
        const assetExists = state.assets.some(
          (asset) => asset.id === action.entry.assetId,
        );
        if (!assetExists) {
          return failure("unknown_asset", "That asset does not exist");
        }
      }
      if (action.entry.completedOn > today) {
        return failure("future_date", "History cannot be logged in the future");
      }
      if (state.history.length >= 500) {
        return failure("limit_reached", "You can log up to 500 history entries");
      }
      return commit(state, resolved, {
        ...state,
        history: [
          ...state.history,
          {
            ...action.entry,
            id: newId(),
            source: "user_reported",
            createdAt: nowIso,
          },
        ],
      });
    }

    case "history.update": {
      const original = state.history.find(entry => entry.id === action.entryId);
      if (!original) return failure("unknown_history", "That history entry does not exist");
      const entry = { ...original, ...action.patch, id: original.id,
        createdAt: original.createdAt, source: original.source };
      if (entry.completedOn > today) return failure("future_date", "History cannot be logged in the future");
      if (entry.assetId && !state.assets.some(asset => asset.id === entry.assetId)) {
        return failure("unknown_asset", "That asset does not exist");
      }
      return commit(state, resolved, { ...state,
        history: state.history.map(item => item.id === original.id ? entry : item) });
    }

    case "history.remove": {
      const exists = state.history.some(
        (entry) => entry.id === action.entryId,
      );
      if (!exists) {
        return failure("unknown_history", "That history entry does not exist");
      }
      return commit(state, resolved, {
        ...state,
        history: state.history.filter(
          (entry) => entry.id !== action.entryId,
        ),
      });
    }

    case "task.add": {
      if (action.task.assetId) {
        const assetExists = state.assets.some(
          (asset) => asset.id === action.task.assetId,
        );
        if (!assetExists) {
          return failure("unknown_asset", "That asset does not exist");
        }
      }
      const dateCheck = checkTaskDate(action.task.targetDate, today, {
        requireHorizon: false,
      });
      if (!dateCheck.ok) return dateCheck;
      if (hasDuplicateActiveTask(state, action.task)) {
        return failure("duplicate_task", "That task is already active");
      }
      return commit(state, resolved, {
        ...state,
        tasks: [
          ...state.tasks,
          {
            ...action.task,
            id: newId(),
            rationale: action.task.rationale ?? "",
            contextRefs: [],
            assumptions: action.task.assumptions ?? [],
            source: "manual",
            status: "planned",
            lockedDate: false,
            completedAt: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        ],
      });
    }

    case "task.update": {
      const task = state.tasks.find((item) => item.id === action.taskId);
      if (!task) {
        return failure("unknown_task", "That task does not exist");
      }
      if (task.status === "completed") {
        return failure(
          "completed_immutable",
          "Completed tasks cannot be edited",
        );
      }

      const nextAssetId =
        action.patch.assetId === undefined
          ? task.assetId
          : action.patch.assetId;
      if (
        nextAssetId &&
        !state.assets.some((asset) => asset.id === nextAssetId)
      ) {
        return failure("unknown_asset", "That asset does not exist");
      }

      if (
        action.patch.targetDate !== undefined &&
        action.patch.targetDate !== task.targetDate
      ) {
        if (task.lockedDate) {
          return failure(
            "locked_date",
            "This task's date is locked. Unlock it before changing the date",
          );
        }
        const dateCheck = checkTaskDate(
          action.patch.targetDate,
          today,
          { requireHorizon: false },
        );
        if (!dateCheck.ok) return dateCheck;
      }

      const nextTask: Task = {
        ...applyTaskPatch(task, action.patch, nowIso),
        status:
          task.status === "deferred" && action.patch.targetDate
            ? "planned"
            : task.status,
      };

      if (hasDuplicateActiveTask(state, nextTask, task.id)) {
        return failure("duplicate_task", "That task is already active");
      }

      return commit(state, resolved, {
        ...state,
        tasks: state.tasks.map((item) =>
          item.id === task.id ? nextTask : item,
        ),
      });
    }

    case "task.complete": {
      const task = state.tasks.find((item) => item.id === action.taskId);
      if (!task) {
        return failure("unknown_task", "That task does not exist");
      }
      if (task.status === "completed") {
        return failure("already_completed", "That task is already completed");
      }
      return commit(state, resolved, {
        ...state,
        tasks: state.tasks.map((item) =>
          item.id === task.id
            ? {
                ...item,
                status: "completed",
                completedAt: nowIso,
                updatedAt: nowIso,
              }
            : item,
        ),
      });
    }

    case "task.defer": {
      const task = state.tasks.find((item) => item.id === action.taskId);
      if (!task) {
        return failure("unknown_task", "That task does not exist");
      }
      if (task.status === "completed") {
        return failure(
          "completed_immutable",
          "Completed tasks cannot be deferred",
        );
      }
      if (task.lockedDate) {
        return failure(
          "locked_date",
          "This task's date is locked. Unlock it before changing the date",
        );
      }
      const dateCheck = checkTaskDate(action.targetDate, today, {
        requireHorizon: false,
      });
      if (!dateCheck.ok) return dateCheck;

      return commit(state, resolved, {
        ...state,
        tasks: state.tasks.map((item) =>
          item.id === task.id
            ? {
                ...item,
                status: "deferred",
                targetDate: action.targetDate,
                updatedAt: nowIso,
              }
            : item,
        ),
      });
    }

    case "task.lock": {
      const task = state.tasks.find((item) => item.id === action.taskId);
      if (!task) {
        return failure("unknown_task", "That task does not exist");
      }
      if (task.status === "completed") {
        return failure(
          "completed_immutable",
          "Completed tasks cannot be changed",
        );
      }
      if (action.locked && !task.targetDate) {
        return failure(
          "invalid_action",
          "Add a target date before locking it",
        );
      }
      if (task.lockedDate === action.locked) {
        return failure("no_changes", "The task lock is already up to date");
      }
      return commit(state, resolved, {
        ...state,
        tasks: state.tasks.map((item) =>
          item.id === task.id
            ? { ...item, lockedDate: action.locked, updatedAt: nowIso }
            : item,
        ),
      });
    }

    case "task.delete": {
      const exists = state.tasks.some((task) => task.id === action.taskId);
      if (!exists) {
        return failure("unknown_task", "That task does not exist");
      }
      return commit(state, resolved, {
        ...state,
        tasks: state.tasks.filter((task) => task.id !== action.taskId),
      });
    }

    case "dismissal.add": {
      const existing = state.dismissals.filter(
        (dismissal) =>
          !(
            dismissal.fingerprint === action.dismissal.fingerprint &&
            dismissal.contextFingerprint ===
              action.dismissal.contextFingerprint
          ),
      );
      return commit(state, resolved, {
        ...state,
        dismissals: [...existing, action.dismissal].slice(-300),
      });
    }

    case "proposal.apply": {
      const { actionId } = action;
      const parsed = proposalResponseSchema.safeParse(action.proposal);
      if (!parsed.success) return failure("invalid_action", "Invalid proposal");
      const proposal = parsed.data;
      if (proposal.householdId !== state.householdId || proposal.baseRevision !== state.revision) {
        return failure(
          "stale_proposal",
          "Your home changed since this suggestion was created. Refresh suggestions",
        );
      }
      if (state.appliedActionIds.includes(actionId)) {
        return failure("already_applied", "This suggestion was already applied");
      }

      const proposalAction = proposal.actions.find(
        (item) => item.actionId === actionId,
      );
      if (!proposalAction) {
        return failure(
          "unknown_proposal_action",
          "That suggestion no longer exists",
        );
      }

      const check = validateActionForProposal(
        state,
        proposal,
        proposalAction,
        today,
      );
      if (!check.ok) return failure(check.code, check.message);

      const appliedIds = appendAppliedAction(state, proposalAction.actionId);
      const source = proposal.mode === "demo" ? "demo" : "ai";

      switch (proposalAction.type) {
        case "no_action":
          return failure("no_changes", "There is nothing to apply");

        case "add_room":
          return commit(state, resolved, {
            ...state,
            profile: {
              ...state.profile,
              rooms: [
                ...state.profile.rooms,
                { id: newId(), name: proposalAction.room.name.trim() },
              ],
            },
            appliedActionIds: appliedIds,
          });

        case "add_history":
          return commit(state, resolved, {
            ...state,
            history: [
              ...state.history,
              {
                ...proposalAction.history,
                id: newId(),
                source: proposal.mode === "demo" ? "demo" : "user_reported",
                createdAt: nowIso,
              },
            ],
            appliedActionIds: appliedIds,
          });

        case "add_asset":
          return commit(state, resolved, {
            ...state,
            assets: [
              ...state.assets,
              { ...proposalAction.asset, id: newId() },
            ],
            appliedActionIds: appliedIds,
          });

        case "update_profile": {
          const profile = applyProfilePatch(
            state.profile,
            proposalAction.profile,
          );
          return commit(state, resolved, {
            ...state,
            profile,
            appliedActionIds: appliedIds,
          });
        }

        case "add_task":
          return commit(state, resolved, {
            ...state,
            tasks: [
              ...state.tasks,
              {
                ...proposalAction.task,
                id: newId(),
                rationale: proposalAction.rationale,
                contextRefs: proposalAction.contextRefs,
                assumptions: proposalAction.assumptions,
                source,
                status: "planned",
                lockedDate: false,
                completedAt: null,
                createdAt: nowIso,
                updatedAt: nowIso,
              },
            ],
            appliedActionIds: appliedIds,
          });

        case "update_task": {
          const task = state.tasks.find(
            (item) => item.id === proposalAction.taskId,
          );
          if (!task) {
            return failure("unknown_task", "That task does not exist");
          }
          const nextTask: Task = {
            ...applyTaskPatch(task, proposalAction.patch, nowIso),
            rationale: proposalAction.rationale,
            contextRefs: proposalAction.contextRefs,
            assumptions: proposalAction.assumptions,
            status:
              task.status === "deferred" && proposalAction.patch.targetDate
                ? "planned"
                : task.status,
          };
          return commit(state, resolved, {
            ...state,
            tasks: state.tasks.map((item) =>
              item.id === task.id ? nextTask : item,
            ),
            appliedActionIds: appliedIds,
          });
        }
      }
    }
  }
}
