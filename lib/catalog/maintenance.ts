import type { MaintenanceCategory } from "@/lib/domain/schemas";

// Recognition vocabulary, not a service-interval table.
export const catalog: Record<MaintenanceCategory, RegExp> = {
  air_conditioner: /\b(?:acs?|air[- ]?condition(?:er|ing)s?)\b/i,
  water_purifier: /\b(?:water purifier|purifier|ro filter)s?\b/i,
  refrigerator: /\b(?:fridge|refrigerator)s?\b/i,
  washing_machine: /\b(?:washing machine|washer)s?\b/i,
  microwave: /\bmicrowaves?\b/i, geyser: /\b(?:geyser|water heater)s?\b/i,
  fan: /\bfans?\b/i, electrical: /\b(?:electrical|socket|switch|wiring)\b/i,
  plumbing: /\b(?:plumbing|tap|pipe|drain)\b/i,
  cleaning: /\b(?:clean\w*|guests?|visitors?|tidy|dust\w*|diwali|deepavali|birthdays?|party|parties|gatherings?|housewarmings?)\b/i,
  pest_control: /\b(?:pests?|termites?|cockroaches?)\b/i, other: /\S/,
};

export const guidance = {
  appliances: "No verified service intervals. Unknown service date: ask about records or suggest checking manufacturer guidance only. Recent service is evidence against a repeat.",
  cleaning: "Only suggest preparation for a stated need or event. Do not schedule after the event.",
  risks: "No diagnosis or DIY instructions. For urgent gas, electrical or flooding hazards recommend qualified emergency help, with no tasks.",
};
