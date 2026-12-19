import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("Register, log back in, analyse a payment and resolve a private alert", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (
      r.status() >= 400 &&
      !(r.url().endsWith("/auth/me") && r.status() === 401)
    )
      errors.push(r.url() + " " + r.status());
  });
  const snap = async (name: string) => {
    if (process.env.SHOTS)
      await page.screenshot({
        path: process.env.SHOTS + "/" + name + ".jpg",
        quality: 90,
        type: "jpeg",
      });
  };
  const email = "atlas-" + randomUUID() + "@example.org",
    password = randomUUID();
  const go = async (path: string) => {
    await page.locator('aside a[href="/' + path + '"]').click();
    await expect(page.locator("main h1")).toBeVisible();
  };
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await expect(page.locator(".strip")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await snap("landing");
  await button("Sign in").click();
  await button("Create a free account").click();
  await page.locator("[name=full_name]").fill("Demo analyst");
  async function submit(name: string) {
    await page.locator("[name=email]").fill(email);
    await page.locator("[name=password]").fill(password);
    await page
      .locator("dialog")
      .getByRole("button", { name, exact: true })
      .click();
    await expect(page.locator(".stats")).toBeVisible();
  }
  await submit("Create account");
  await button("Sign out").click();
  await page.waitForURL("/");
  await expect(page.locator("dialog")).toHaveCount(0);
  await button("Sign in").click();
  await submit("Sign in");
  await expect(page.getByText("Detection performance")).toBeVisible();
  await page.locator("main h1").click();
  await expect(page.locator(".recharts-area").first()).toBeVisible();
  await page.mouse.move(0, 0);
  await snap("dashboard");
  await page.getByLabel("Merchant category").selectOption("grocery");
  await expect(page.locator(".cat").first()).toContainText("grocery");
  await go("transactions");
  await expect(
    page.getByTitle("Open Investigation Dossier").first(),
  ).toBeVisible();
  const request = async (path: string, run: () => Promise<unknown>) => {
    const [res] = await Promise.all([
      page.waitForResponse(
        (r) =>
          new URL(r.url()).pathname === "/api/" + path &&
          (path !== "transactions" ||
            new URL(r.url()).searchParams.get("sort_by") === "amount"),
      ),
      run(),
    ]);
    expect(res.ok(), path).toBeTruthy();
    return res.json();
  };
  const query = (run: () => Promise<unknown>) => request("transactions", run);
  const sorted = await query(() => button("Amount (INR)").click());
  expect(sorted.transactions[0].amount).toBeGreaterThanOrEqual(
    sorted.transactions[1].amount,
  );
  await expect(
    page.locator("tbody tr").first().locator("td").first(),
  ).toHaveAttribute("title", sorted.transactions[0].id);
  const next = await query(() => button("Next page").click());
  expect(next.page).toBe(2);
  await query(() => button("Previous page").click());
  await page.getByPlaceholder(/Search by Transaction/).fill("Mumbai");
  const city = await query(() =>
    page.getByPlaceholder(/Search by Transaction/).press("Enter"),
  );
  expect(city.total).toBeGreaterThan(0);
  expect(city.transactions[0].location_city).toBe("Mumbai");
  const reset = await query(() => button("Reset").click());
  expect(reset.total).toBeGreaterThan(city.total);
  await expect(page.getByLabel("Search transactions")).toHaveValue("");
  await expect(
    page.locator("tbody tr").first().locator("td").first(),
  ).toHaveAttribute("title", reset.transactions[0].id);
  await page.getByTitle("Open Investigation Dossier").first().click();
  await expect(page.getByText("Transaction details")).toBeVisible();
  await page.keyboard.press("Escape");
  await go("alerts");
  await button("Investigate").first().click();
  await page
    .getByLabel("Review status", { exact: true })
    .selectOption("Closed");
  const note = "Synthetic payment reviewed in end-to-end test";
  await page.getByLabel("Analyst notes", { exact: true }).fill(note);
  await button("Update Investigation Record").click();
  await expect(page.getByText("Review saved")).toBeVisible();
  await page.reload();
  await button("Investigate").first().click();
  await expect(page.getByLabel("Analyst notes", { exact: true })).toHaveValue(
    note,
  );
  await expect(page.getByLabel("Review status", { exact: true })).toHaveValue(
    "Closed",
  );
  await expect(page.getByText(note, { exact: true }).last()).toBeVisible();
  await page.keyboard.press("Escape");
  await go("network");
  await expect(page.locator("svg g.cursor-pointer").first()).toBeVisible();
  await page.getByTitle("Zoom In").click();
  await page.getByTitle("Reset View").click();
  await page.mouse.move(0, 0);
  await snap("network");
  const graph = await request("transactions/network-graph", () =>
    page.getByLabel("Connection limit").selectOption("25"),
  );
  expect(graph.edges.length).toBe(25);
  await page.locator('svg g[role="button"]').first().press("Enter");
  await go("detection-lab");
  await expect(page.locator("tbody tr").first()).toBeVisible();
  await page.getByLabel("IQR multiplier").press("ArrowRight");
  await request("detection/run", () => button("Run detection").click());
  await expect(page.locator("tbody tr").first()).toBeVisible();
  const comparison = await request("detection/governance-benchmarks", () =>
    button("Compare policies").click(),
  );
  expect(comparison.policies.length).toBe(3);
  await go("playground");
  await expect(page.getByText(/Velocity Burst Fraud/)).toBeVisible();
  await expect(
    page.getByText("Ensemble risk score", { exact: true }),
  ).toBeVisible();
  const normal = await request("scenarios/simulate-what-if", () =>
    button("Baseline Normal").click(),
  );
  const burst = await request("scenarios/simulate-what-if", () =>
    button("Velocity Burst Fraud").click(),
  );
  expect(burst.modified.ensemble_risk_score).toBeGreaterThan(
    normal.modified.ensemble_risk_score,
  );
  await expect(
    page.getByText(burst.modified.risk_level + " RISK", { exact: true }),
  ).toBeVisible();
  await go("business-impact");
  await expect(page.locator(".recharts-wrapper").first()).toBeVisible();
  const impact = await request("business-impact/simulate", () =>
    page.getByLabel("Scoring model").selectOption("iforest"),
  );
  expect(impact.selected_model).toBe("iforest");
  const higher = await request("business-impact/simulate", () =>
    page.getByLabel("Risk alert threshold").press("ArrowRight"),
  );
  expect(higher.investigation_workload_alerts).toBeLessThanOrEqual(
    impact.investigation_workload_alerts,
  );
  await go("sql-insights");
  await button("Run query").click();
  await expect(page.locator("tbody tr").first()).toBeVisible();
  await expect(page.locator("meter").first()).toBeVisible();
  await go("datasets");
  await page.locator("[type=file]").setInputFiles({
    name: "sample.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Sender,Receiver,Amount,Date\\na,b,500,2026-08-01\\na,b,50000,2026-08-02".replaceAll(
        "\\n",
        "\n",
      ),
    ),
  });
  await page.locator("[type=checkbox]").check();
  await button("Evaluate file").click();
  await expect(page.getByText("sample.csv · Saved")).toBeVisible();
  await button("Generate and score").click();
  await expect(page.getByText(/Simulation · seed/)).toBeVisible();
  await button("Open saved report").click();
  await expect(page.getByText("sample.csv · Saved")).toBeVisible();
  await go("methodology");
  await button("Toggle theme").click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await button("Sign out").click();
  await page.waitForURL("/");
  await expect(page.locator("dialog")).toHaveCount(0);
  await expect(button("Sign in")).toBeVisible();
  expect(errors).toEqual([]);
});
test("Phone layout, guest session and page widths", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".strip")).toBeVisible();
  await page.getByText("Explore dashboard").click();
  await expect(page.locator(".stats")).toBeVisible();
  for (const name of [
    "dashboard",
    "transactions",
    "alerts",
    "network",
    "playground",
    "business-impact",
    "sql-insights",
    "datasets",
    "detection-lab",
    "methodology",
  ]) {
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page.locator('aside a[href="/' + name + '"]').click();
    await expect(page.locator("main h1")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("alert")).toHaveCount(0);
    expect
      .soft(
        await page.evaluate(() => document.documentElement.scrollWidth),
        name,
      )
      .toBeLessThanOrEqual(390);
    if (process.env.SHOTS)
      await page.screenshot({
        path: process.env.SHOTS + "/m-" + name + ".png",
      });
  }
});

test("Invalid scenario inputs show an error and a correction restores results", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Explore dashboard").click();
  await expect(page.locator(".stats")).toBeVisible();
  await page.locator('aside a[href="/playground"]').click();
  await expect(
    page.getByText("Ensemble risk score", { exact: true }),
  ).toBeVisible();
  const mean = page.getByLabel("Historical mean");
  await mean.fill("0");
  await expect(page.getByRole("alert")).toContainText("Invalid input");
  await expect(
    page.getByText("Ensemble risk score", { exact: true }),
  ).toHaveCount(0);
  await mean.fill("850");
  await expect(
    page.getByText("Ensemble risk score", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
