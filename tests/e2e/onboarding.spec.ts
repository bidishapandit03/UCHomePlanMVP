import { expect, type Page, test } from "@playwright/test";

const LOCAL_STATE_KEY = "uc-homeplan:state:v1";
const ONBOARDING_KEY = "uc-homeplan:onboarding:v1";

function storeRoot(page: Page) {
  return page.locator("[data-store-status]").first();
}

async function waitForReady(page: Page) {
  await expect(storeRoot(page)).toHaveAttribute(
    "data-store-status",
    /ready|recovered|unavailable/,
  );
}

test("demo onboarding extracts, restores a draft and saves only after confirmation", async ({ page }) => {
  await page.goto("/onboarding");
  await waitForReady(page);
  await page.getByLabel("Describe your home").fill(
    "I live in a 3BHK apartment with a kitchen and a balcony. I have an AC and a geyser. I am free on weekends.",
  );
  await page.getByRole("button", { name: "Extract with AI" }).click();
  await expect(page.getByText("Review before saving")).toBeVisible();
  await expect(page.getByLabel("Home type")).toHaveValue(/3BHK/i);
  await expect(page.getByLabel("Room name").first()).toHaveValue("kitchen");

  expect(await page.evaluate(key => sessionStorage.getItem(key), ONBOARDING_KEY)).not.toBeNull();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).revision, LOCAL_STATE_KEY))
    .toBe(0);

  await page.reload();
  await waitForReady(page);
  await expect(page.getByText("Review before saving")).toBeVisible();
  await expect(page.getByLabel("Home type")).toHaveValue(/3BHK/i);

  await page.getByTestId("save-onboarding").click();
  await expect(page.getByRole("heading", { level: 1, name: "Your home is ready" })).toBeVisible();
  await expect(storeRoot(page)).toHaveAttribute("data-store-revision", "1");
  await expect(page.getByText("Rooms").locator("..")).toContainText("2");

  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), LOCAL_STATE_KEY);
  expect(saved.revision).toBe(1);
  expect(saved.profile.homeType).toMatch(/3BHK/i);
  expect(saved.profile.rooms.map((room: { name: string }) => room.name)).toEqual(
    expect.arrayContaining(["kitchen", "balcony"]),
  );
  expect(saved.assets.map((asset: { category: string }) => asset.category)).toEqual(
    expect.arrayContaining(["air_conditioner", "geyser"]),
  );
});

test("manual onboarding and My Home editing work without any AI call", async ({ page }) => {
  await page.goto("/onboarding");
  await waitForReady(page);
  await page.getByRole("button", { name: "Set up manually" }).first().click();
  await expect(page.getByText("Review before saving")).toBeVisible();
  await page.getByRole("button", { name: "Add room" }).click();
  await page.getByLabel("Room name").fill("Study");
  await page.getByTestId("save-onboarding").click();
  await expect(page.getByRole("heading", { level: 1, name: "Your home is ready" })).toBeVisible();
  await expect(storeRoot(page)).toHaveAttribute("data-store-revision", "1");

  await page.getByRole("link", { name: "Review My Home" }).click();
  await expect(page).toHaveURL("/my-home");
  await page.getByLabel("New room name").fill("Store room");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Store room")).toBeVisible();
  await expect(storeRoot(page)).toHaveAttribute("data-store-revision", "2");

  const noDraft = await page.evaluate(key => sessionStorage.getItem(key), ONBOARDING_KEY);
  expect(noDraft).toBeNull();
});
