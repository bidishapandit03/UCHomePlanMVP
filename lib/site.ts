import {
  CalendarRange,
  House,
  LayoutDashboard,
  type LucideIcon,
} from "lucide-react";

export type AiMode = "live" | "demo" | "unavailable";

export const site = {
  name: "UC HomePlan",
  tagline: "Your home, thoughtfully planned.",
  disclaimer:
    "Independent student prototype — not an official Urban Company service.",
  privacySummary:
    "Live AI requests send relevant details to Google Gemini. Google may use inputs and responses to improve its products, including through human review. Use fictional details only. Never enter personal or confidential information.",
};

export type NavItem = {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
};

export const navItems: NavItem[] = [
  {
    href: "/home",
    label: "Home",
    description: "Overview",
    icon: LayoutDashboard,
  },
  {
    href: "/plan",
    label: "Plan",
    description: "90-day plan",
    icon: CalendarRange,
  },
  {
    href: "/my-home",
    label: "My Home",
    description: "Profile & assets",
    icon: House,
  },
];
