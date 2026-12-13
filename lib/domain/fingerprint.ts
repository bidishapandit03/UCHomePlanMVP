import type { HomeState, ProposalAction, Task } from "./schemas";
import { monthKey } from "./dates";

export function normalizeText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function hashFingerprint(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function taskFingerprint(input: {
  category: string;
  title: string;
  assetId: string | null;
}): string {
  return [
    input.category,
    hashFingerprint(normalizeText(input.title)),
    input.assetId ?? "none",
  ].join(":");
}

export function taskFingerprintFromTask(task: Task): string {
  return taskFingerprint({
    category: task.category,
    title: task.title,
    assetId: task.assetId,
  });
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }

  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));

  return `{${entries
    .map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`)
    .join(",")}}`;
}

export function actionFingerprint(action: ProposalAction): string {
  switch (action.type) {
    case "add_task":
      return `add_task:${taskFingerprint({
        category: action.task.category,
        title: action.task.title,
        assetId: action.task.assetId,
      })}`;
    case "update_task":
      return `update_task:${action.taskId}:${hashFingerprint(
        stableStringify(action.patch),
      )}`;
    case "add_asset":
      return `add_asset:${action.asset.category}:${hashFingerprint(
        normalizeText(action.asset.label),
      )}`;
    case "add_room":
      return `add_room:${hashFingerprint(normalizeText(action.room.name))}`;
    case "add_history":
      return `add_history:${hashFingerprint(normalizeText(action.history.label))}:${
        action.history.completedOn
      }:${action.history.assetId ?? "none"}`;
    case "update_profile":
      return `update_profile:${hashFingerprint(
        stableStringify(action.profile),
      )}`;
    case "no_action":
      return "no_action";
  }
}

export function dismissalContextFingerprint(
  state: HomeState,
  action: ProposalAction,
): string {
  const availableDays = [...state.profile.preferences.availableDays]
    .sort()
    .join(",");

  const hashContext = (type: string, parts: string[]): string =>
    `${type}:${hashFingerprint(parts.join("|"))}`;

  switch (action.type) {
    case "add_task": {
      const asset = action.task.assetId
        ? state.assets.find((item) => item.id === action.task.assetId)
        : undefined;

      return hashContext("add_task", [
        asset?.category ?? "no_asset",
        asset?.lastServicedOn ?? "unknown_service_date",
        action.task.targetDate ? monthKey(action.task.targetDate) : "unscheduled",
        availableDays,
      ]);
    }
    case "update_task": {
      const task = state.tasks.find((item) => item.id === action.taskId);
      const asset = task?.assetId
        ? state.assets.find((item) => item.id === task.assetId)
        : undefined;

      return hashContext("update_task", [
        task?.updatedAt ?? "missing_task",
        asset?.lastServicedOn ?? "unknown_service_date",
        action.patch.targetDate
          ? monthKey(action.patch.targetDate)
          : "no_date_change",
        availableDays,
      ]);
    }
    case "add_asset":
      return hashContext("add_asset", [availableDays]);
    case "add_room":
      return hashContext("add_room", [availableDays]);
    case "add_history":
      return hashContext("add_history", [availableDays]);
    case "update_profile":
      return hashContext("update_profile", [availableDays]);
    case "no_action":
      return "no_action";
  }
}

export function isActionDismissed(
  state: HomeState,
  action: ProposalAction,
): boolean {
  const fingerprint = actionFingerprint(action);
  const contextFingerprint = dismissalContextFingerprint(state, action);

  return state.dismissals.some(
    (dismissal) =>
      dismissal.fingerprint === fingerprint &&
      dismissal.contextFingerprint === contextFingerprint,
  );
}
