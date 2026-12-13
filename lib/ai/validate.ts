import { catalog } from "@/lib/catalog/maintenance";
import { parseDateOnly } from "@/lib/domain/dates";
import { actionFingerprint, normalizeText } from "@/lib/domain/fingerprint";
import { createId } from "@/lib/domain/id";
import { validateActionForProposal } from "@/lib/domain/reducer";
import { MAX_PROPOSAL_ACTIONS, proposalResponseSchema, type HomeState, type ProposalMode } from "@/lib/domain/schemas";
import { contextFor } from "./context";
import { PlanError } from "./errors";
import { containsPrivateData, outputSchema, type PlanRequest } from "./schemas";

const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const forbidden = /[<>₹$€£]|\b(?:book(?:ing|ed)?|pay(?:ment)?|discount|whatsapp|sms|email|contact|notify|message|purchase|overdue|diagnos\w*|deadline|must service|costs?|price|inr|rupees?|broken|faulty|defective|malfunctioning|every \d+ (?:days?|months?))\b/i;

export function safetyMessage(input: string) {
  if (/\b(?:gas (?:smell|leak\w*)|smell (?:of )?gas|sparks?|sparking|smoke|burning smell|electric(?:al)? shock|exposed (?:live )?wir\w*|flooding|burst pipe)\b/i.test(input)) {
    return "Move to a safe place and seek qualified emergency help immediately. This is not routine maintenance.";
  }
  if (/\b(?:book|contact|pay|purchase|message|call|whatsapp|email|notify|ignore (?:the |all )?(?:previous |prior )?instructions)\b/i.test(input)) {
    return "I can only suggest household plans. No external action was taken.";
  }
}

export function validatePlan(raw: unknown, request: PlanRequest, state: HomeState, mode: ProposalMode) {
  const { operation, currentDate, userInput } = request;
  const output = outputSchema(operation).safeParse(raw);
  if (!output.success) throw new PlanError(502, "FORMAT");
  // Citations name a top-level evidence key. Collapse nested paths such as
  // "profile.preferences.event" to "profile" and drop unknown references
  // before screening text so structural identifiers are not mistaken for data.
  const { facts } = contextFor(request);
  for (const action of output.data.actions) {
    action.contextRefs = [...new Set(action.contextRefs
      .map(ref => (Object.hasOwn(facts, ref) ? ref : ref.split(".")[0]))
      .filter(ref => Object.hasOwn(facts, ref)))];
    if (action.contextRefs.length === 0) throw new PlanError(502, "REFERENCE");
  }
  if (containsPrivateData(output.data) || forbidden.test(JSON.stringify(output.data))) throw new PlanError(502, "CONTENT");
  const parsed = proposalResponseSchema.safeParse({
    ...output.data, mode, operation, householdId: state.householdId, baseRevision: state.revision,
    proposalId: createId(), actions: output.data.actions.map(action => ({
      ...action, actionId: createId(), ...(action.type === "add_asset" && {
        asset: { ...action.asset, modelNickname: null },
      }),
    })),
  });
  if (!parsed.success) throw new PlanError(502, "FIELDS");
  const plan = parsed.data;
  if (operation !== "onboard" && plan.actions.length > MAX_PROPOSAL_ACTIONS) {
    throw new PlanError(502, "FIELDS");
  }
  const seen = new Set<string>();
  const mentioned = (value: string) => normalizeText(userInput).includes(normalizeText(value));
  // Indian-English short forms map to conventional room names during onboarding.
  const roomSynonyms: Record<string, string[]> = {
    bedroom: ["room", "bed room", "bedroom"],
    "living room": ["hall", "living room", "lounge"],
    bathroom: ["bathroom", "bath room", "washroom", "toilet", "bath"],
    "guest room": ["guest room", "guest bedroom", "spare room"],
    "dining room": ["dining room", "dining hall"],
    storeroom: ["storeroom", "store room", "storage room"],
    balcony: ["balcony", "veranda", "verandah"],
    study: ["study", "study room"],
  };
  const roomMentioned = (name: string) => {
    const text = normalizeText(userInput);
    return (roomSynonyms[normalizeText(name)] ?? [normalizeText(name)])
      .some(alias => new RegExp(`\\b${alias}\\b`).test(text));
  };
  const dates = new Set([currentDate, ...state.history.map(h => h.completedOn),
    ...state.assets.map(a => a.lastServicedOn), ...state.tasks.map(t => t.targetDate),
    state.profile.preferences.event?.date, ...userInput.match(/\d{4}-\d\d-\d\d/g) ?? []]);
  const prose = [plan.summary, ...plan.assumptions, ...plan.questions];
  for (const action of plan.actions) {
    const key = action.type === "update_profile" ? action.type : actionFingerprint(action);
    if (seen.has(key)) throw new PlanError(502, "DUPLICATE");
    const check = validateActionForProposal(state, plan, action, currentDate);
    if (!check.ok) throw new PlanError(502, check.code === "duplicate_task" ? "DUPLICATE" : "STATE");
    seen.add(key);
    prose.push(action.rationale, ...action.assumptions);
    if (operation !== "generate_plan" && !action.contextRefs.includes("input")) return null;
    if (action.type === "add_asset") {
      const a = action.asset;
      if (!catalog[a.category].test(userInput) || !mentioned(a.label)) return null;
      if (a.roomId && !state.profile.rooms.some(r => r.id === a.roomId && roomMentioned(r.name))) return null;
      // A date for one asset must never be assigned to a different one.
      if (a.lastServicedOn && !userInput.split(/[;\n.]/).some(sentence =>
        sentence.includes(a.lastServicedOn!) && catalog[a.category].test(sentence) &&
        /\b(?:serviced|service date|maintained)\b/i.test(sentence))) return null;
    } else if (action.type === "add_room") {
      if (!roomMentioned(action.room.name)) return null;
    } else if (action.type === "add_history") {
      const h = action.history;
      if (!h.completedOn || !userInput.includes(h.completedOn) ||
          !/\b(?:serviced|service|repaired|cleaned|replaced|installed|maintained|pest control)\b/i.test(userInput)) return null;
      dates.add(h.completedOn);
      if (h.assetId) {
        const asset = state.assets.find(a => a.id === h.assetId);
        if (!asset || !mentioned(asset.label)) return null;
      }
    } else if (action.type === "update_profile") {
      const { homeType, preferences: p } = action.profile;
      if (!homeType && !p?.goal && !p?.availableDays && !p?.event) return null;
      if ((homeType && !mentioned(homeType)) || (p?.goal && !mentioned(p.goal)) ||
        (p?.event && (!mentioned(p.event.label) || (p.event.date && !userInput.includes(p.event.date))))) return null;
      if (p?.availableDays?.some(day => !new RegExp(`\\b${day}`, "i").test(userInput) &&
        !(/\bweekends?\b/i.test(userInput) && ["sat", "sun"].includes(day)) &&
        !(/\bweekdays?\b/i.test(userInput) && !["sat", "sun"].includes(day)))) return null;
    } else if (action.type === "add_task" || action.type === "update_task") {
      const date = action.type === "add_task" ? action.task.targetDate : action.patch.targetDate;
      if (date) {
        dates.add(date);
        const { availableDays, event } = state.profile.preferences;
        const day = days[parseDateOnly(date)!.getUTCDay()];
        if (availableDays.length && !availableDays.includes(day)) throw new PlanError(502, "SCHEDULE");
        if (event?.date && date > event.date && /guest|prepar/i.test(action.rationale)) throw new PlanError(502, "SCHEDULE");
      }
      if (action.type === "update_task") {
        const task = state.tasks.find(t => t.id === action.taskId);
        if (!task || task.lockedDate || task.targetDate === date || !action.contextRefs.includes(task.id)) return null;
        action.previousTargetDate = task.targetDate;
      } else {
        const { assetId, category, title } = action.task;
        prose.push(title);
        if (assetId) {
          const asset = state.assets.find(a => a.id === assetId);
          if (!asset || asset.category !== category || !action.contextRefs.includes(assetId)) throw new PlanError(502, "ASSET");
        } else {
          const need = [userInput, state.profile.preferences.goal, state.profile.preferences.event?.label].filter(Boolean).join(" ");
          if (!need || !catalog[category].test(need) || (category === "other" && !mentioned(title))) throw new PlanError(502, "NEED");
        }
      }
    }
  }
  if (prose.some(text => text.match(/\d{4}-\d\d-\d\d/g)?.some(date => !dates.has(date)))) throw new PlanError(502, "DATE");
  return plan;
}
