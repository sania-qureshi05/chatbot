import { test, expect } from "@playwright/test";

/**
 * The one critical path per 12-testing-strategy.md that must never break:
 *   Login -> Table -> Order -> Kitchen -> Ready -> Bill -> Payment -> Close Table
 *
 * The strategy doc describes this run as Waiter (create/send) + Kitchen (accept/ready)
 * + Cashier (bill/payment) in sequence. This build's kickoff brief explicitly restricts
 * login to Owner/Manager only — Cashier/Waiter/Kitchen stay in the RoleName enum and
 * RBAC middleware for later, but have no UX built and are rejected at login (see
 * app/api/auth/login/route.test.ts). Owner/Manager operate every station themselves,
 * so this test drives the whole path as Owner, which is the only way the path is
 * actually reachable in this build.
 */
test("critical path: Login -> Table -> Order -> Kitchen -> Ready -> Bill -> Payment -> Close Table", async ({
  page,
}) => {
  // --- Login ---
  await page.goto("/login");
  await page.getByLabel("Email").fill("owner@demo.rest");
  await page.getByLabel("Password").fill("demo1234");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  // --- Table: seat a fresh, Available table ---
  await page.goto("/tables");
  const tableButton = page.locator('[data-testid="table-card"][data-table-status="AVAILABLE"]').first();
  const tableName = (await tableButton.locator("span").first().innerText()).trim();
  await tableButton.click();
  await expect(page).toHaveURL(/\/pos\?tableId=/);

  // --- Order: add one item and send it to the kitchen ---
  const menuItemButton = page.locator('[data-testid="pos-menu-item"]:not([disabled])').first();
  await menuItemButton.click();

  // Items with variants/modifiers open a picker dialog instead of adding straight to
  // cart (see components/pos/pos-client.tsx's tapItem) — handle both cases.
  const addInPicker = page.getByRole("button", { name: /^Add ·/ });
  if (await addInPicker.isVisible().catch(() => false)) {
    await addInPicker.click();
  }

  await expect(page.getByText("Add items from the menu.")).not.toBeVisible();
  await page.getByRole("button", { name: "Send to kitchen" }).click();
  await expect(page.getByText(/Sent to kitchen/)).toBeVisible();

  // --- Kitchen: advance the one item CONFIRMED -> PREPARING -> READY ---
  await page.goto("/kitchen");
  const kitchenCard = page.getByTestId("kitchen-order-card").filter({ hasText: tableName });
  await expect(kitchenCard).toBeVisible();
  const itemLine = kitchenCard.locator("button").first();

  // advanceItem's PATCH is fire-and-forget from Playwright's point of view — click()
  // only waits for the click to dispatch, not for the app's fetch to resolve and
  // re-render. Waiting on the response itself (rather than e.g. a fixed delay) makes
  // sure each transition has actually landed before the next click or navigation, so
  // navigating away doesn't abort an in-flight request.
  async function advanceAndWait() {
    await Promise.all([
      page.waitForResponse(
        (res) => res.url().includes("/api/kitchen/order-items/") && res.request().method() === "PATCH",
      ),
      itemLine.click(),
    ]);
  }
  await advanceAndWait(); // -> PREPARING
  await advanceAndWait(); // -> READY

  // --- Bill: mark served, which (per this build's own auto-billing behavior) moves
  // the table straight to Billing and redirects to the bill screen automatically ---
  await page.goto("/orders");
  await page.getByRole("button", { name: "Active" }).click();
  await page.getByTestId("order-row").filter({ hasText: tableName }).first().click();
  await expect(page).toHaveURL(/\/orders\/[a-z0-9]+$/);
  await page.getByRole("button", { name: "Mark served" }).click();
  await expect(page).toHaveURL(/\/orders\/[a-z0-9]+\/payment$/);

  // --- Payment: record the full amount due ---
  await page.getByRole("button", { name: /^Full/ }).click();
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByRole("link", { name: "View receipt" })).toBeVisible();

  // --- Close Table: the table is back to Available ---
  await page.goto("/tables");
  const freedTable = page.getByTestId("table-card").filter({ hasText: tableName });
  await expect(freedTable).toHaveAttribute("data-table-status", "AVAILABLE");
});
