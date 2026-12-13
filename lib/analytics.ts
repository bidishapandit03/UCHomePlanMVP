"use client";

const STORAGE_KEY = "uc-homeplan:analytics";
const RETENTION_DAYS = 30;

type AnalyticsEvent =
  | "onboarding_started"
  | "onboarding_completed"
  | "plan_requested"
  | "plan_generated"
  | "plan_failed"
  | "suggestion_shown"
  | "suggestion_accepted"
  | "suggestion_edited"
  | "suggestion_dismissed"
  | "task_completed"
  | "task_deferred"
  | "replan_requested"
  | "replan_applied"
  | "perceived_planning_effort"
  | "would_consider_uc";

interface AnalyticsEventMetadata {
  eventId: string;
  timestamp: string;
  mode: "demo" | "live";
  event: AnalyticsEvent;
  [key: string]: unknown;
}

// Helper: generate a simple opaque ID (base32-like, no sensitive chars)
function generateEventId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let id = "";
  for (let i = 0; i < 12; i++) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }
  return id;
}

function getStorage(): AnalyticsEventMetadata[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    // Prune events older than RETENTION_DAYS
    const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
    return parsed.filter((e: AnalyticsEventMetadata) => new Date(e.timestamp).getTime() >= cutoff);
  } catch {
    return [];
  }
}

function saveStorage(events: AnalyticsEventMetadata[]): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(events));
  } catch {
    // sessionStorage full or inaccessible; silently drop
  }
}

// Append a single event, pruning old ones
export function logEvent(type: AnalyticsEvent, mode: "demo" | "live" = "demo", extraMetadata: { [key: string]: unknown } = {}): void {
  const event: AnalyticsEventMetadata = {
    eventId: generateEventId(),
    timestamp: new Date().toISOString(),
    mode,
    event: type,
    ...extraMetadata,
  };
  const events = [...getStorage(), event].slice(-200); // keep last 200 events
  saveStorage(events);
}

// Export the raw storage for inspection/export (no PII, no raw prompts or AI responses)
export function getAnalyticalEvents(): AnalyticsEventMetadata[] {
  return getStorage();
}

// Export the count of events by type — for metric definitions and denominators
export function getEventCounts(): Record<AnalyticsEvent, number> {
  const counts: Record<AnalyticsEvent, number> = {
    onboarding_started: 0,
    onboarding_completed: 0,
    plan_requested: 0,
    plan_generated: 0,
    plan_failed: 0,
    suggestion_shown: 0,
    suggestion_accepted: 0,
    suggestion_edited: 0,
    suggestion_dismissed: 0,
    task_completed: 0,
    task_deferred: 0,
    replan_requested: 0,
    replan_applied: 0,
    perceived_planning_effort: 0,
    would_consider_uc: 0,
  };
  const events = getStorage();
  for (const e of events) {
    const type = e.event;
    if (type in counts) {
      counts[type as AnalyticsEvent]++;
    }
  }
  return counts;
}