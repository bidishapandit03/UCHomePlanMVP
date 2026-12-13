import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ModeBadge } from "@/components/shell/mode-badge";
import { navItems, site } from "@/lib/site";

describe("foundation", () => {
  it("exposes the three primary destinations", () => {
    expect(navItems.map((item) => item.label)).toEqual([
      "Home",
      "Plan",
      "My Home",
    ]);
  });

  it("renders the demo mode label", () => {
    render(<ModeBadge mode="demo" />);
    expect(screen.getByText("Demo mode")).toBeInTheDocument();
  });

  it("renders the live mode label", () => {
    render(<ModeBadge mode="live" />);
    expect(screen.getByText("Live AI")).toBeInTheDocument();
  });

  it("keeps the independent prototype disclaimer", () => {
    expect(site.disclaimer).toContain("not an official Urban Company service");
  });
});
