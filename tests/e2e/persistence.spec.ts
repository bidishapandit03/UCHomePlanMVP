import { expect, type Page, test } from "@playwright/test";

const LOCAL_STATE_KEY = "uc-homeplan:state:v1";
const SESSION_KEY = "uc-homeplan:proposals:v1";

function storeRoot(page: Page) {
  return page.locator("[data-store-status]").first();
}

async function waitForReady(page: Page) {
  await expect(storeRoot(page)).toHaveAttribute(
    "data-store-status",
    /ready|recovered|unavailable/,
  );
}

async function loadSample(page: Page) {
  await page.getByTestId("load-sample").click();
  await expect(page.getByTestId("demo-badge")).toBeVisible();
  await expect(storeRoot(page)).toHaveAttribute("data-store-status", "ready");
}

test("sample home survives a full page refresh and reset clears it", async ({
  page,
}) => {
  await page.goto("/my-home");
  await waitForReady(page);
  await expect(storeRoot(page)).toHaveAttribute("data-store-revision", "0");

  await loadSample(page);
  await expect(storeRoot(page)).toHaveAttribute("data-store-revision", "1");

  const saved = await page.evaluate(
    (key) => window.localStorage.getItem(key),
    LOCAL_STATE_KEY,
  );
  expect(saved).not.toBeNull();
  const parsed = JSON.parse(saved as string);
  expect(parsed.schemaVersion).toBe(2);
  expect(parsed.revision).toBe(1);
  expect(parsed.tasks).toHaveLength(3);
  expect(parsed.tasks[0].source).toBe("demo");

  await page.reload();
  await waitForReady(page);
  await expect(page.getByTestId("demo-badge")).toBeVisible();
  await expect(storeRoot(page)).toHaveAttribute("data-store-revision", "1");

  await page.getByTestId("reset-data").click();
  await expect(
    page.getByRole("alertdialog", { name: /reset local data/i }),
  ).toBeVisible();
  await page.getByTestId("reset-confirm").click();

  await expect(page.getByTestId("demo-badge")).toHaveCount(0);
  await expect(storeRoot(page)).toHaveAttribute("data-store-revision", "0");
  await expect(storeRoot(page)).toHaveAttribute("data-store-status", "ready");

  await page.reload();
  await waitForReady(page);
  await expect(page.getByTestId("demo-badge")).toHaveCount(0);
  await expect(storeRoot(page)).toHaveAttribute("data-store-revision", "0");
  const fresh = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), LOCAL_STATE_KEY);
  expect(fresh.householdId).not.toBe(parsed.householdId);
  expect(fresh.tasks).toEqual([]);
});

test("same-tab reload keeps a draft out of approved tasks and other tabs", async ({ page }) => {
  await page.goto("/my-home");
  await waitForReady(page);
  const before = await page.evaluate(([local, session]) => {
    const raw = localStorage.getItem(local)!;
    const { householdId, revision, schemaVersion } = JSON.parse(raw);
    const now = new Date().toISOString();
    const proposal = {
      householdId, baseRevision: revision, mode: "demo", operation: "generate_plan",
      proposalId: crypto.randomUUID(), summary: "Synthetic example", createdAt: now, updatedAt: now,
      actions: [{ actionId: crypto.randomUUID(), type: "add_task", rationale: "Sample guest event",
        task: { title: "Prepare guest room", category: "cleaning", priority: "low",
          assetId: null, targetDate: null, dueWindow: null } }],
    };
    sessionStorage.setItem(session, JSON.stringify({ schemaVersion, updatedAt: now,
      proposalsByOperation: { generate_plan: proposal } }));
    return raw;
  }, [LOCAL_STATE_KEY, SESSION_KEY]);
  await page.reload();
  await waitForReady(page);
  await page.getByText("Storage details").click();
  await expect(page.getByText("Pending suggestions").locator("..")).toContainText("1 (this tab)");
  expect(await page.evaluate(key => localStorage.getItem(key), LOCAL_STATE_KEY)).toBe(before);
  const second = await page.context().newPage();
  await second.goto("/my-home");
  await waitForReady(second);
  expect(await second.evaluate(key => sessionStorage.getItem(key), SESSION_KEY)).toBeNull();
  await loadSample(second);
  await expect(storeRoot(page)).toHaveAttribute("data-store-revision", "1");
  expect(await page.evaluate(key => sessionStorage.getItem(key), SESSION_KEY)).toBeNull();
});

test("concurrent replacements based on the same revision commit once", async ({ page }) => {
  const second = await page.context().newPage();
  const pages = [page, second];
  await Promise.all(pages.map(async tab => {
    await tab.goto("/my-home");
    await waitForReady(tab);
  }));
  // Hold a shared gate until both writes are queued against revision zero.
  await page.evaluate(async key => {
    await new Promise<void>(ready => {
      void navigator.locks.request(key, () => new Promise<void>(release => {
        window.addEventListener("release-test-lock", () => release(), { once: true });
        ready();
      }));
    });
  }, LOCAL_STATE_KEY);
  try {
    await Promise.all(pages.map(tab => tab.getByTestId("load-sample").click()));
    await expect.poll(() => page.evaluate(async key =>
      (await navigator.locks.query()).pending?.filter(lock => lock.name === key).length,
    LOCAL_STATE_KEY)).toBe(2);
  } finally {
    await page.evaluate(() => window.dispatchEvent(new Event("release-test-lock")));
  }
  for (const tab of pages) await expect(storeRoot(tab)).toHaveAttribute("data-store-revision", "1");
  const conflicts = await Promise.all(pages.map(tab => tab.getByText(/changed in another tab/).count()));
  expect(conflicts[0] + conflicts[1]).toBe(1);
});

test("corrupt saved data recovers gracefully", async ({ page }) => {
  await page.addInitScript(
    ({ key }) => {
      window.localStorage.setItem(key, "{not-json");
    },
    { key: LOCAL_STATE_KEY },
  );

  await page.goto("/my-home");
  await waitForReady(page);
  await expect(storeRoot(page)).toHaveAttribute(
    "data-store-status",
    "recovered",
  );
  await expect(page.getByTestId("store-status")).toContainText("Recovery needed");
  await expect(page.getByTestId("demo-badge")).toHaveCount(0);

  await expect(page.getByTestId("load-sample")).toBeDisabled();
  expect(await page.evaluate(key => localStorage.getItem(key), LOCAL_STATE_KEY)).toBe("{not-json");
  await page.getByTestId("reset-data").click();
  await page.getByTestId("reset-confirm").click();
  await expect(storeRoot(page)).toHaveAttribute("data-store-status", "ready");
  await loadSample(page);
});

test("another tab sees committed local changes", async ({ page }) => {
  await page.goto("/my-home");
  await waitForReady(page);
  await loadSample(page);

  const second = await page.context().newPage();
  await second.goto("/my-home");
  await waitForReady(second);
  await expect(second.getByTestId("demo-badge")).toBeVisible();
  await expect(storeRoot(second)).toHaveAttribute(
    "data-store-revision",
    "1",
  );

  await page.getByTestId("reset-data").click();
  await page.getByTestId("reset-confirm").click();
  await expect(storeRoot(page)).toHaveAttribute("data-store-revision", "0");
  await expect(storeRoot(second)).toHaveAttribute("data-store-revision", "0");
  await expect(second.getByTestId("demo-badge")).toHaveCount(0);

  await second.close();
});
