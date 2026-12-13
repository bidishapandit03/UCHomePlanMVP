import type { DayOfWeek, MaintenanceCategory } from "@/lib/domain/schemas";

export const categoryLabels: Record<MaintenanceCategory, string> = {
  air_conditioner: "Air conditioner",
  water_purifier: "Water purifier",
  refrigerator: "Refrigerator",
  washing_machine: "Washing machine",
  microwave: "Microwave",
  geyser: "Geyser",
  fan: "Fan",
  electrical: "Electrical",
  plumbing: "Plumbing",
  cleaning: "Cleaning",
  pest_control: "Pest control",
  other: "Other",
};

export const categoryOptions = Object.entries(categoryLabels) as [
  MaintenanceCategory,
  string,
][];

export const dayLabels: Record<DayOfWeek, string> = {
  mon: "Mon",
  tue: "Tue",
  wed: "Wed",
  thu: "Thu",
  fri: "Fri",
  sat: "Sat",
  sun: "Sun",
};

export const dayOptions = Object.entries(dayLabels) as [DayOfWeek, string][];
