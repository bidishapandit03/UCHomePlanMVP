import { addCalendarDays, DEFAULT_TIMEZONE, todayInTimeZone } from "@/lib/domain/dates";
import {
  SCHEMA_VERSION,
  type HomeState,
} from "@/lib/domain/schemas";

export const DEMO_IDS = {
  household: "00000000-0000-4000-8000-000000000100",
  rooms: {
    livingRoom: "00000000-0000-4000-8000-000000000101",
    kitchen: "00000000-0000-4000-8000-000000000102",
    bathroom: "00000000-0000-4000-8000-000000000103",
    bedroom: "00000000-0000-4000-8000-000000000104",
  },
  assets: {
    airConditioner: "00000000-0000-4000-8000-000000000201",
    waterPurifier: "00000000-0000-4000-8000-000000000202",
    washingMachine: "00000000-0000-4000-8000-000000000203",
  },
  history: {
    acService: "00000000-0000-4000-8000-000000000301",
    purifierFilter: "00000000-0000-4000-8000-000000000302",
    washingMachineService: "00000000-0000-4000-8000-000000000303",
  },
  tasks: {
    acFilter: "00000000-0000-4000-8000-000000000401",
    purifierFilter: "00000000-0000-4000-8000-000000000402",
    washingMachineDescale: "00000000-0000-4000-8000-000000000403",
  },
} as const;

export function createDemoHomeState(
  options: { now?: Date; revision?: number; householdId?: string } = {},
): HomeState {
  const now = options.now ?? new Date();
  const today = todayInTimeZone(DEFAULT_TIMEZONE, now);
  const nowIso = now.toISOString();

  return {
    schemaVersion: SCHEMA_VERSION,
    householdId: options.householdId ?? DEMO_IDS.household,
    revision: options.revision ?? 0,
    profile: {
      homeType: "2BHK apartment",
      rooms: [
        { id: DEMO_IDS.rooms.livingRoom, name: "Living room" },
        { id: DEMO_IDS.rooms.kitchen, name: "Kitchen" },
        { id: DEMO_IDS.rooms.bathroom, name: "Bathroom" },
        { id: DEMO_IDS.rooms.bedroom, name: "Bedroom" },
      ],
      preferences: {
        availableDays: ["sat", "sun"],
        timezone: DEFAULT_TIMEZONE,
        goal: "Keep the home running smoothly",
        event: null,
      },
    },
    assets: [
      {
        id: DEMO_IDS.assets.airConditioner,
        category: "air_conditioner",
        label: "Bedroom AC",
        roomId: DEMO_IDS.rooms.bedroom,
        lastServicedOn: addCalendarDays(today, -180),
        modelNickname: null,
      },
      {
        id: DEMO_IDS.assets.waterPurifier,
        category: "water_purifier",
        label: "Kitchen water purifier",
        roomId: DEMO_IDS.rooms.kitchen,
        lastServicedOn: addCalendarDays(today, -120),
        modelNickname: null,
      },
      {
        id: DEMO_IDS.assets.washingMachine,
        category: "washing_machine",
        label: "Washing machine",
        roomId: DEMO_IDS.rooms.bathroom,
        lastServicedOn: addCalendarDays(today, -75),
        modelNickname: null,
      },
    ],
    history: [
      {
        id: DEMO_IDS.history.acService,
        assetId: DEMO_IDS.assets.airConditioner,
        label: "AC service",
        completedOn: addCalendarDays(today, -180),
        source: "demo",
        createdAt: nowIso,
      },
      {
        id: DEMO_IDS.history.purifierFilter,
        assetId: DEMO_IDS.assets.waterPurifier,
        label: "Water purifier filter change",
        completedOn: addCalendarDays(today, -120),
        source: "demo",
        createdAt: nowIso,
      },
      {
        id: DEMO_IDS.history.washingMachineService,
        assetId: DEMO_IDS.assets.washingMachine,
        label: "Washing machine service",
        completedOn: addCalendarDays(today, -75),
        source: "demo",
        createdAt: nowIso,
      },
    ],
    tasks: [
      {
        id: DEMO_IDS.tasks.acFilter,
        category: "air_conditioner",
        title: "Clean the bedroom AC filter",
        assetId: DEMO_IDS.assets.airConditioner,
        targetDate: addCalendarDays(today, 10),
        dueWindow: "morning",
        priority: "high",
        rationale:
          "Demo data: suggested from the last recorded AC service, not a live recommendation.",
        contextRefs: ["Demo fixture", "Bedroom AC"],
        assumptions: ["The AC is used regularly"],
        source: "demo",
        status: "planned",
        lockedDate: false,
        completedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: DEMO_IDS.tasks.purifierFilter,
        category: "water_purifier",
        title: "Check the water purifier filter",
        assetId: DEMO_IDS.assets.waterPurifier,
        targetDate: addCalendarDays(today, 40),
        dueWindow: "afternoon",
        priority: "medium",
        rationale:
          "Demo data: a gentle reminder to check the filter. Confirm with the purifier indicator or manual.",
        contextRefs: ["Demo fixture", "Kitchen water purifier"],
        assumptions: ["The purifier is used daily"],
        source: "demo",
        status: "planned",
        lockedDate: false,
        completedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: DEMO_IDS.tasks.washingMachineDescale,
        category: "washing_machine",
        title: "Plan a washing machine cleaning",
        assetId: DEMO_IDS.assets.washingMachine,
        targetDate: addCalendarDays(today, 75),
        dueWindow: "evening",
        priority: "low",
        rationale:
          "Demo data: sample upkeep task. No live diagnosis is implied.",
        contextRefs: ["Demo fixture", "Washing machine"],
        assumptions: ["The machine is used a few times a week"],
        source: "demo",
        status: "planned",
        lockedDate: false,
        completedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    dismissals: [],
    appliedActionIds: [],
    events: [],
    updatedAt: nowIso,
  };
}
