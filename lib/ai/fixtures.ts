import { catalog } from "@/lib/catalog/maintenance";
import { addCalendarDays, parseDateOnly } from "@/lib/domain/dates";
import type { DayOfWeek } from "@/lib/domain/schemas";
import type { ModelPlan, PlanRequest } from "./schemas";

const roomWords = /\b(living room|kitchen|bedroom|bathroom|balcony|dining room|study)\b/gi;
const assetOrder = [
  "air_conditioner", "water_purifier", "refrigerator", "washing_machine",
  "microwave", "geyser", "fan",
] as const;

function demoOnboard(r: PlanRequest): ModelPlan {
  const input = r.userInput;
  const actions: ModelPlan["actions"] = [];
  const base = { contextRefs: ["input"], assumptions: [] };
  const homeType = input.match(/\b\d\s*BHK\b/i)?.[0] ?? input.match(/\b(?:apartment|flat|villa|independent house)\b/i)?.[0];
  const days: DayOfWeek[] | undefined = /\bweekends?\b/i.test(input) ? ["sat", "sun"]
    : /\bweekdays?\b/i.test(input) ? ["mon", "tue", "wed", "thu", "fri"] : undefined;
  const event = input.match(diwali)?.[0] ?? input.match(/\b(?:guests?|visitors?)\b/i)?.[0];
  if (homeType || days || event) {
    actions.push({ type: "update_profile", ...base,
      rationale: "Copied from your description. Edit anything that is not exact.",
      profile: {
        ...(homeType ? { homeType } : {}),
        preferences: {
          ...(days ? { availableDays: days } : {}),
          ...(event ? { event: { label: event, date: null } } : {}),
        },
      } });
  }
  const rooms = new Set<string>();
  for (const match of input.matchAll(roomWords)) {
    const name = match[0];
    if (!rooms.has(name.toLowerCase()) && r.snapshot.profile.rooms.every(room => room.name.toLowerCase() !== name.toLowerCase())) {
      rooms.add(name.toLowerCase());
      actions.push({ type: "add_room", ...base, rationale: "You mentioned this room.",
        room: { name } });
    }
  }
  for (const category of assetOrder) {
    const match = input.match(catalog[category]);
    if (!match) continue;
    const label = match[0].replace(/\s+/g, " ").trim();
    if (r.snapshot.assets.some(asset => asset.category === category &&
      asset.label.toLowerCase() === label.toLowerCase())) continue;
    actions.push({ type: "add_asset", ...base, rationale: "You mentioned this appliance. Confirm the details.",
      asset: { category, label, roomId: null, lastServicedOn: null } });
  }
  const questions = /\b(?:last month|last year|don'?t remember|do not remember|not sure)\b/i.test(input)
    ? ["When exactly was it last serviced? Add a date only if you know it."] : [];
  return {
    summary: actions.length ? "Demo fixture: review these extracted details. Nothing is saved yet."
      : "Demo fixture: no matching example. You can set up manually.",
    actions: actions.slice(0, 8), questions, assumptions: [],
  };
}

const diwali = /\b(?:diwali|deepavali)\b/i;
const diwaliSteps = [
  ["Clear clutter before Diwali", "Start with surfaces you want to decorate so they are easier to clean."],
  ["Dust shelves and windowsills for Diwali", "Dust before the final floor clean so you only need to sweep once."],
  ["Sweep and tidy the entrance for Diwali", "Leave the entrance for a final tidy-up just before the celebration."],
] as const;

export function demoPlan(r: PlanRequest): ModelPlan {
  const result: ModelPlan = {
    summary: "Demo fixture: no new suggestions for now.", actions: [], questions: [], assumptions: [],
  };
  const { tasks, profile } = r.snapshot;
  if (r.operation === "onboard") return demoOnboard(r);
  if (r.operation === "replan" && /week later/i.test(r.userInput)) {
    const task = tasks.find(t => t.status !== "completed" && !t.lockedDate && t.targetDate);
    if (task?.targetDate) {
      const targetDate = addCalendarDays(task.targetDate, 7);
      if (targetDate >= r.currentDate && targetDate <= addCalendarDays(r.currentDate, 90) &&
        (!profile.preferences.availableDays.length || profile.preferences.availableDays.includes(
          (["sun", "mon", "tue", "wed", "thu", "sat"] as const)[parseDateOnly(targetDate)!.getUTCDay()]))) {
        result.actions.push({ type: "update_task", taskId: task.id, patch: { targetDate },
          contextRefs: ["input", task.id], assumptions: ["The first flexible task is the one to move."],
          rationale: "You asked to move a task one week later." });
      }
    }
  } else if (r.operation === "capture_task" || r.operation === "generate_plan") {
    const { event, goal } = profile.preferences;
    const context = r.userInput || (r.operation === "generate_plan" ? `${event?.label ?? ""} ${goal ?? ""}` : "");
    if (diwali.test(context)) {
      if (/\b(?:no cleaning|already cleaned|not celebrating)\b/i.test(context) ||
          (event?.date && diwali.test(event.label) && event.date < r.currentDate)) return result;
      for (const [title, rationale] of diwaliSteps) {
        if (tasks.some(task => task.title === title)) continue;
        result.actions.push({ type: "add_task", rationale,
          task: { title, category: "cleaning", assetId: null, targetDate: null, dueWindow: null, priority: "low" },
          contextRefs: [r.userInput ? "input" : "profile"], assumptions: ["You want to prepare your home for Diwali."] });
        if (r.operation === "capture_task") break;
      }
      if (result.actions.length) result.summary = "Demo: Diwali preparation in suggested order. Choose dates that suit you.";
      return result;
    }
    if (!/\b(?:guests?|visitors?)\b/i.test(context) || tasks.some(t => /guest/i.test(t.title))) return result;
    result.actions.push({ type: "add_task", task: { title: "Prepare for guests", category: "cleaning",
      assetId: null, targetDate: null, dueWindow: null, priority: "low" },
      contextRefs: [r.userInput ? "input" : "profile"], assumptions: ["Some preparation may be helpful."],
        rationale: "You mentioned guests. Choose a convenient time before their visit." });
  }
  if (result.actions.length) result.summary = "Demo fixture: review this sample suggestion.";
  return result;
}
