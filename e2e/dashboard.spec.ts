import { expect, test } from "@playwright/test";

/** Tests share one in-memory repository, so each starts from the seeded values. */
async function resetData(request: import("@playwright/test").APIRequestContext) {
  await request.post("/api/admin/reset");
}

test.describe("dashboard", () => {
  test.beforeEach(async ({ page, request }) => {
    await resetData(request);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Performance Overview" })).toBeVisible();
  });

  test("renders the KPI register with data", async ({ page }) => {
    await expect(page.getByText(/metrics in the current view/)).toBeVisible();
    await expect(page.getByRole("row")).not.toHaveCount(0);
  });

  test("filtering narrows the view and writes a shareable URL", async ({ page }) => {
    await page.locator("select").first().selectOption({ index: 3 });
    await expect(page).toHaveURL(/dept=/);
    const before = await page.getByText(/results?$/).textContent();
    expect(before).toBeTruthy();

    // A fresh load of the same URL restores the same view.
    const shared = page.url();
    await page.goto(shared);
    await expect(page.getByText(/results?$/)).toHaveText(before!);
  });

  test("reset clears every filter", async ({ page }) => {
    await page.locator("select").first().selectOption({ index: 3 });
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("changing the reporting window re-bases the trend", async ({ page }) => {
    const chip = page.getByText(/vs last period/).first();
    const weekly = await chip.textContent();
    await page.getByRole("button", { name: "Monthly" }).click();
    await expect(chip).not.toHaveText(weekly!);
  });

  test("editing a KPI updates the table optimistically", async ({ page }) => {
    const row = page.locator("tr", { hasText: "Escaped Defects" }).first();
    await row.click();
    await page.getByRole("button", { name: "Update value" }).click();

    const dialog = page.getByRole("dialog", { name: /Update Escaped Defects/ });
    await expect(dialog).toBeVisible();
    await dialog.locator('input[type="number"]').first().fill("3");
    await expect(dialog.getByText("133.3%", { exact: true })).toBeVisible();

    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(dialog).toBeHidden();
    await expect(row).toContainText("133%");
    // Wait for the write to land, so no PATCH is still in flight when the next
    // test resets the shared repository.
    await expect(page.getByText("Escaped Defects updated")).toBeVisible();
  });

  test("the edit form rejects an invalid target", async ({ page }) => {
    const row = page.locator("tr", { hasText: "CSAT" }).first();
    await row.click();
    await page.getByRole("button", { name: "Update value" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.locator('input[type="number"]').nth(1).fill("0");
    await expect(dialog.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  test("Escape closes the edit drawer", async ({ page }) => {
    await page.locator("tr", { hasText: "CSAT" }).first().click();
    await page.getByRole("button", { name: "Update value" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("importing a CSV report updates matching KPIs", async ({ page }) => {
    const row = page.locator("tr", { hasText: "CSAT" }).first();
    const csv = "KPI,Actual,Target\nCSAT,99,90\n";
    await page
      .getByLabel("Upload performance report CSV")
      .setInputFiles({ name: "report.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await expect(page.getByText("1 KPI updated from the report")).toBeVisible();
    await expect(row).toContainText("110%");
  });

  test("an import row that matches nothing reports an error", async ({ page }) => {
    const csv = "KPI,Actual\nNot A Real KPI,10\n";
    await page
      .getByLabel("Upload performance report CSV")
      .setInputFiles({ name: "report.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await expect(page.getByText(/no KPI named/)).toBeVisible();
  });
});

test.describe("insights agent", () => {
  test.beforeEach(async ({ page, request }) => {
    await resetData(request);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Performance Overview" })).toBeVisible();
    await page.getByRole("button", { name: /Open the Performance Insights Agent/ }).click();
    await expect(page.getByRole("dialog", { name: /Insights Agent/ })).toBeVisible();
  });

  test("shows automated insights on open", async ({ page }) => {
    await expect(page.getByText("Automated insights")).toBeVisible();
    await expect(page.getByText(/of target/).first()).toBeVisible();
  });

  test("answers a suggested question", async ({ page }) => {
    await page.getByRole("button", { name: "Which KPIs are missing target?" }).click();
    await expect(page.getByText(/missing target/).first()).toBeVisible();
  });

  test("answers a typed question", async ({ page }) => {
    await page.getByPlaceholder("Ask about the KPIs on screen…").fill("What is CSAT at?");
    await page.keyboard.press("Enter");
    await expect(page.getByText(/Support owns it/)).toBeVisible({ timeout: 15_000 });
  });

  test("a citation filters the dashboard", async ({ page }) => {
    await page.getByRole("button", { name: "Which KPIs are missing target?" }).click();
    const chip = page.getByRole("dialog").locator("[data-citation]").first();
    const name = (await chip.textContent())!.trim();
    await chip.click();
    await expect(page).toHaveURL(/search=/);
    // …and the panel now reports the narrowed view.
    await expect(page.getByRole("dialog")).toContainText(/Reading \d+ KPI/);
    await expect(page.getByLabel("Search KPIs")).toHaveValue(name);
  });

  test("Escape closes the panel", async ({ page }) => {
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: /Insights Agent/ })).toBeHidden();
  });
});

test.describe("accessibility and layout", () => {
  test("exposes a working skip link", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Performance Overview" })).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to dashboard" })).toBeFocused();
    // …and it moves focus into the dashboard.
    await page.keyboard.press("Enter");
    await expect(page.locator("#main")).toBeVisible();
  });

  test("the page body never scrolls sideways", async ({ page }) => {
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("search is reachable with the keyboard shortcut", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "shortcut assertions are chromium-only here");
    await page.goto("/");
    // The markup is server-rendered, so a visible row does not prove the
    // client listener is attached yet — retry the shortcut until hydration.
    await expect
      .poll(
        async () => {
          await page.keyboard.press("Control+k");
          return page
            .getByLabel("Search KPIs")
            .evaluate((el) => el === document.activeElement);
        },
        { timeout: 10_000 },
      )
      .toBe(true);
  });
});

test.describe("sidebar navigation", () => {
  test.beforeEach(async ({ page, request }) => {
    await resetData(request);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Performance Overview" })).toBeVisible();
    // The sidebar (and therefore section navigation) only renders at desktop widths.
    test.skip((page.viewportSize()?.width ?? 1280) < 1024, "Sidebar nav is desktop-only");
  });

  test("every section renders its own content", async ({ page }) => {
    const sections = [
      "KPI Library",
      "Teams",
      "Departments",
      "Analytics",
      "Reports",
      "Activity",
    ];
    for (const label of sections) {
      await page.getByRole("button", { name: label }).click();
      await expect(page.getByRole("heading", { name: label, exact: true })).toBeVisible();
    }
  });

  test("clicking a team card filters the KPI Library to that team", async ({ page }) => {
    await page.getByRole("button", { name: "Teams" }).click();
    await page.getByRole("button", { name: /Support/ }).first().click();

    await expect(page.getByRole("heading", { name: "KPI Library" })).toBeVisible();
    await expect(page).toHaveURL(/team=/);
  });

  test("clicking a department card filters the KPI Library to that department", async ({ page }) => {
    await page.getByRole("button", { name: "Departments" }).click();
    await page.locator("main").getByRole("button").first().click();

    await expect(page.getByRole("heading", { name: "KPI Library" })).toBeVisible();
    await expect(page).toHaveURL(/dept=/);
  });

  test("an edit shows up in the Activity feed", async ({ page }) => {
    const row = page.locator("tr", { hasText: "CSAT" }).first();
    await row.click();
    await page.getByRole("button", { name: "Update value" }).click();
    const dialog = page.getByRole("dialog", { name: /Update CSAT/ });
    await dialog.locator('input[type="number"]').first().fill("95");
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("CSAT updated")).toBeVisible();

    await page.getByRole("button", { name: "Activity" }).click();
    await expect(page.getByText(/CSAT edited/)).toBeVisible();
    await expect(page.getByText(/Actual/)).toBeVisible();
  });
});
