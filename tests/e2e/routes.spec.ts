import { expect, test } from "@playwright/test";

const routes = [
  { path: "/", heading: "Your home, thoughtfully planned.", title: "UC HomePlan" },
  { path: "/onboarding", heading: "Describe your home", title: "Set up · UC HomePlan" },
  { path: "/home", heading: "Home", title: "Home · UC HomePlan" },
  { path: "/plan", heading: "Your plan", title: "Plan · UC HomePlan" },
  { path: "/my-home", heading: "My Home", title: "My Home · UC HomePlan" },
];

for (const route of routes) {
  test(`renders ${route.path}`, async ({ page }) => {
    await page.goto(route.path);
    await expect(
      page.getByRole("heading", { level: 1, name: route.heading }),
    ).toBeVisible();
    await expect(page).toHaveTitle(route.title);
    await expect(page.getByText("Live AI", { exact: true })).toHaveCount(0);
    await expect(page.locator('[data-slot="badge"]:visible').first()).toHaveText(/Demo mode|AI unavailable/);
    await expect(page.getByText(/Independent student prototype — not an official Urban Company service/)).toBeVisible();
  });
}

test("skip link and primary navigation work across routes", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  const nav = page.getByRole("navigation", { name: "Primary" });
  for (const path of ["/home", "/plan", "/my-home"]) {
    const link = nav.locator(`a[href="${path}"]`);
    await link.click();
    await expect(page).toHaveURL(path);
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
  }
});

test("sample link opens the controls without loading data", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Explore sample home" }).click();
  await expect(page.getByTestId("load-sample")).toBeVisible();
  await expect(page.getByTestId("demo-badge")).toHaveCount(0);
});

test("plan filters fit and respond to keyboard navigation", async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/plan");
  const tabs = page.getByRole("tablist", { name: "Task status" });
  await expect(tabs.getByRole("tab")).toHaveCount(5);
  expect(await tabs.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth)).toBe(true);
  await tabs.getByRole("tab", { name: "Upcoming" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tabpanel", { name: "Unscheduled" })).toBeVisible();
});

test("unknown routes return 404 with a path back home", async ({ page }) => {
  const response = await page.goto("/unknown-page");
  expect(response?.status()).toBe(404);
  await page.getByRole("link", { name: "Go home" }).click();
  await expect(page).toHaveURL("/home");
});
