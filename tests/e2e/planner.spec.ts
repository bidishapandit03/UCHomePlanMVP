import { randomUUID } from "node:crypto";

import { expect, type Page, test } from "@playwright/test";

function storeRoot(page: Page) {
  return page.locator("[data-store-status]").first();
}

async function waitForReady(page: Page) {
  await expect(storeRoot(page)).toHaveAttribute(
    "data-store-status",
    /ready|recovered|unavailable/,
  );
}

async function mockPlan(page: Page) {
  await page.route("**/api/ai/plan", async route => {
    const request = route.request().postDataJSON() as {
      operation: string;
      currentDate: string;
      baseRevision: number;
      snapshot: { householdId: string };
    };
    const actions = request.operation === "generate_plan"
      ? [
          {
            actionId: randomUUID(),
            type: "add_task",
            rationale: "A flexible tidy-up keeps the balcony usable.",
            contextRefs: ["profile"],
            assumptions: ["The balcony is part of this home."],
            task: {
              title: "Deep clean balcony",
              category: "cleaning",
              assetId: null,
              targetDate: request.currentDate,
              dueWindow: "morning",
              priority: "medium",
            },
          },
          {
            actionId: randomUUID(),
            type: "add_task",
            rationale: "Check the filter before heavy use.",
            contextRefs: ["profile"],
            assumptions: [],
            task: {
              title: "Check AC filter",
              category: "air_conditioner",
              assetId: null,
              targetDate: null,
              dueWindow: null,
              priority: "high",
            },
          },
        ]
      : [];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        householdId: request.snapshot.householdId,
        proposalId: randomUUID(),
        baseRevision: request.baseRevision,
        mode: "demo",
        operation: request.operation,
        summary: "A short flexible plan for your home.",
        questions: [],
        assumptions: [],
        actions,
      }),
    });
  });
}

test("generate, edit, accept, reload, dismiss and complete an AI task", async ({ page }) => {
  await mockPlan(page);
  await page.goto("/home");
  await waitForReady(page);
  await page.getByTestId("generate-plan").click();

  const suggestions = page.getByTestId("suggestion-card");
  await expect(suggestions).toHaveCount(2);
  await expect(page.getByText("A short flexible plan for your home.")).toBeVisible();
  await expect(page.getByText("Nothing changes until you accept this card.")).toHaveCount(2);

  const balcony = suggestions.filter({ hasText: "Deep clean balcony" });
  await balcony.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Task", { exact: true }).fill("Deep clean balcony and railings");
  await page.getByRole("button", { name: "Save suggestion" }).click();
  await expect(ballconyTitle(page)).toBeVisible();
  await balcony.getByRole("button", { name: "Accept" }).click();
  await expect(suggestions).toHaveCount(1);

  const ac = suggestions.filter({ hasText: "Check AC filter" });
  await ac.getByRole("button", { name: "Dismiss" }).click();
  await expect(suggestions).toHaveCount(0);

  await expect(page.getByTestId("task-card").filter({ hasText: "Deep clean balcony and railings" })).toBeVisible();
  await expect(page.getByTestId("task-card").filter({ hasText: "Check AC filter" })).toHaveCount(0);

  await page.reload();
  await waitForReady(page);
  const accepted = page.getByTestId("task-card").filter({ hasText: "Deep clean balcony and railings" });
  await expect(accepted).toBeVisible();

  await accepted.getByRole("button", { name: /Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Complete" }).click();
  await expect(page.getByText("Task completed")).toBeVisible();
  await page.getByRole("link", { name: "Open my plan" }).click();
  await page.getByRole("tab", { name: /Completed/ }).click();
  await expect(page.getByTestId("task-card").filter({ hasText: "Deep clean balcony and railings" })).toBeVisible();

  await page.getByTestId("generate-plan").click();
  await expect(page.getByTestId("suggestion-card")).toHaveCount(2);
  await expect(page.getByText(/already active|already completed|dismissed/).first()).toBeVisible();
});

function ballconyTitle(page: Page) {
  return page.getByTestId("suggestion-card").filter({ hasText: "Deep clean balcony and railings" });
}

test("manual task creation, editing, deferral, completion and deletion", async ({ page }) => {
  await page.goto("/plan");
  await waitForReady(page);
  const today = await page.evaluate(() => new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date()));

  await page.getByRole("button", { name: "Add task", exact: true }).click();
  await page.getByLabel("Task", { exact: true }).fill("Tidy the store room");
  await page.getByLabel("Target date (optional)").fill(today);
  await page.getByRole("button", { name: "Add task", exact: true }).last().click();
  await expect(page.getByTestId("task-card").filter({ hasText: "Tidy the store room" })).toBeVisible();

  await page.getByRole("tab", { name: "Calendar" }).click();
  await expect(page.getByTestId("task-card").filter({ hasText: "Tidy the store room" })).toBeVisible();
  await page.getByRole("tab", { name: /Upcoming/ }).click();

  const task = page.getByTestId("task-card").filter({ hasText: "Tidy the store room" });
  await task.getByRole("button", { name: /Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await page.getByLabel("Task", { exact: true }).fill("Tidy and label the store room");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByTestId("task-card").filter({ hasText: "Tidy and label the store room" })).toBeVisible();

  const edited = page.getByTestId("task-card").filter({ hasText: "Tidy and label the store room" });
  await edited.getByRole("button", { name: /Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Change timing" }).click();
  await page.getByRole("button", { name: "In 7 days" }).click();
  await page.getByRole("button", { name: "Update timing" }).click();
  await page.getByRole("tab", { name: /Deferred/ }).click();
  await expect(page.getByTestId("task-card").filter({ hasText: "Tidy and label the store room" })).toBeVisible();

  const deferred = page.getByTestId("task-card").filter({ hasText: "Tidy and label the store room" });
  await deferred.getByRole("button", { name: /Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Complete" }).click();
  await page.getByRole("tab", { name: /Completed/ }).click();
  const completed = page.getByTestId("task-card").filter({ hasText: "Tidy and label the store room" });
  await expect(completed).toBeVisible();

  await completed.getByRole("button", { name: /Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByTestId("task-card").filter({ hasText: "Tidy and label the store room" })).toHaveCount(0);

  await page.reload();
  await waitForReady(page);
  await page.getByRole("tab", { name: /Completed/ }).click();
  await expect(page.getByTestId("task-card").filter({ hasText: "Tidy and label the store room" })).toHaveCount(0);
});

test("a failed AI request shows an error and manual planning still works", async ({ page }) => {
  await page.route("**/api/ai/plan", route => route.fulfill({
    status: 503,
    contentType: "application/json",
    body: JSON.stringify({ error: "AI planning is unavailable. You can continue planning manually." }),
  }));
  await page.goto("/home");
  await waitForReady(page);
  await page.getByTestId("generate-plan").click();
  await expect(page.getByText("AI planning is unavailable. You can continue planning manually.")).toBeVisible();
  await expect(page.getByTestId("suggestion-card")).toHaveCount(0);

  await page.getByRole("button", { name: "Add task", exact: true }).first().click();
  await page.getByLabel("Task", { exact: true }).fill("Plan manually without AI");
  await page.getByRole("button", { name: "Add task", exact: true }).last().click();
  await expect(page.getByTestId("task-card").filter({ hasText: "Plan manually without AI" })).toBeVisible();
});

test("Diwali generates reviewable steps from the planner and saved event", async ({ page }) => {
  await page.goto("/plan");
  await waitForReady(page);
  await page.getByTestId("capture-input").fill("diwali is coming up");
  await page.getByTestId("generate-plan").click();
  const steps = page.getByTestId("suggestion-card").filter({ hasText: /Diwali/ });
  await expect(steps).toHaveCount(3);
  await steps.first().getByRole("button", { name: "Accept" }).click();
  await expect(steps).toHaveCount(2);
  await page.goto("/my-home");
  await waitForReady(page);
  await page.getByLabel("Upcoming event (optional)").fill("Diwali");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByText("Profile saved")).toBeVisible();
  await page.goto("/plan");
  await waitForReady(page);
  await page.getByTestId("generate-plan").click();
  await expect(page.getByText(/2 suggestions ready below/)).toBeVisible();
  await expect(steps).toHaveCount(2);
});

test("Generate my plan works without an event on fresh and sample homes", async ({ page }) => {
  await page.goto("/plan");
  await waitForReady(page);
  await page.getByTestId("generate-plan").click();
  await expect(page.getByText(/No maintenance suggested for now/)).toBeVisible();

  await page.goto("/my-home");
  await waitForReady(page);
  await page.getByTestId("load-sample").click();
  await expect(page.getByLabel("Home type")).toHaveValue("2BHK apartment");
  await page.goto("/plan");
  await waitForReady(page);
  await page.getByTestId("generate-plan").click();
  await expect(page.getByText(/No maintenance suggested for now/)).toBeVisible();
});

test("a zero-suggestion plan is presented as a valid empty result", async ({ page }) => {
  await page.route("**/api/ai/plan", async route => {
    const request = route.request().postDataJSON() as {
      operation: string;
      baseRevision: number;
      snapshot: { householdId: string };
    };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        householdId: request.snapshot.householdId,
        proposalId: randomUUID(),
        baseRevision: request.baseRevision,
        mode: "demo",
        operation: request.operation,
        summary: "Nothing new is needed right now.",
        questions: [],
        assumptions: [],
        actions: [],
      }),
    });
  });
  await page.goto("/home");
  await waitForReady(page);
  await page.getByTestId("generate-plan").click();
  await expect(page.getByText("No maintenance suggested for now. An empty plan is a valid result.")).toBeVisible();
  await expect(page.getByText("No suggestions waiting")).toBeVisible();
  await expect(page.getByTestId("suggestion-card")).toHaveCount(0);
});

test("the labelled demo endpoint creates a grounded suggestion from saved context", async ({ page }) => {
  await page.goto("/my-home");
  await waitForReady(page);
  await page.getByTestId("load-sample").click();
  await expect(page.getByLabel("Home type")).toHaveValue("2BHK apartment");
  await page.getByLabel("Upcoming event (optional)").fill("Guests visiting");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByText("Profile saved")).toBeVisible();

  await page.goto("/home");
  await waitForReady(page);
  await page.getByTestId("generate-plan").click();
  const suggestion = page.getByTestId("suggestion-card").filter({ hasText: "Prepare for guests" });
  await expect(suggestion).toBeVisible();
  await expect(suggestion).toContainText("Demo mode");
  await suggestion.getByRole("button", { name: "Accept" }).click();
  await expect(page.getByTestId("task-card").filter({ hasText: "Prepare for guests" })).toBeVisible();

  await page.reload();
  await waitForReady(page);
  await expect(page.getByTestId("task-card").filter({ hasText: "Prepare for guests" })).toBeVisible();
});
