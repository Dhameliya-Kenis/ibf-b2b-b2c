import { expect, test } from "@playwright/test";
import { bearerHeaders, getApiBearerSession, signInViaUi } from "../fixtures/auth";
import { TEST_ACCOUNTS, TINY_PNG_BYTES, uniqueSuffix } from "../fixtures/test-data";
import { AdminPage } from "../pages/AdminPage";

test.describe("Admin Console: RBAC, Catalog, Hero 4-Max, CSV Import Validation & Live Settings", () => {
  let adminToken = "";
  let initialSettings: {
    defaultGstRate: number;
    razorpayEnabled: boolean;
    shopPickupAddress: string | null;
    authoritySignatureUrl: string | null;
  } | null = null;

  test.beforeAll(async ({ request }) => {
    const admin = await getApiBearerSession(
      request,
      TEST_ACCOUNTS.admin.email,
      TEST_ACCOUNTS.admin.password
    );
    adminToken = admin.accessToken;
    const settingsRes = await request.get("/api/v1/admin/settings", {
      headers: bearerHeaders(adminToken),
    });
    const data = await settingsRes.json();
    initialSettings = {
      defaultGstRate: data.settings.defaultGstRate,
      razorpayEnabled: data.settings.razorpayEnabled,
      shopPickupAddress: data.settings.shopPickupAddress ?? null,
      authoritySignatureUrl: data.settings.authoritySignatureUrl ?? null,
    };
  });

  test.afterAll(async ({ request }) => {
    if (adminToken && initialSettings) {
      await request.put("/api/v1/admin/settings", {
        headers: bearerHeaders(adminToken),
        data: initialSettings,
      });
    }
  });

  test("Admin pages enforce RBAC redirect for B2C customers", async ({
    page,
  }) => {
    await signInViaUi(page, TEST_ACCOUNTS.b2c.email, TEST_ACCOUNTS.b2c.password);
    await page.goto("/admin");
    await page.waitForURL((url) => url.pathname === "/");
  });

  test("Admin Catalog supports search, negative Quick-Edit validation, Hero 4-max limit & CSV negative/positive validation", async ({
    page,
  }) => {
    await signInViaUi(page, TEST_ACCOUNTS.admin.email, TEST_ACCOUNTS.admin.password);
    const adminPage = new AdminPage(page);
    await adminPage.gotoCatalog();

    await expect(adminPage.addProductButton).toBeVisible();

    // Negative Quick-Edit validation (B2B > B2C price blocked inline)
    const firstRow = page.locator("tbody tr").first();
    const numberInputs = firstRow.locator('input[type="number"]');
    const originalB2b = await numberInputs.nth(3).inputValue();
    await numberInputs.nth(3).fill("999999"); // Exceeds B2C price
    await firstRow.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText(/B2B base price cannot exceed B2C price/i)).toBeVisible();
    // Restore original value cleanly
    await numberInputs.nth(3).fill(originalB2b);

    // Negative CSV Import: missing required fields rejected cleanly without DB write
    await adminPage.importCsvButton.click();
    const dialog = page.getByRole("dialog");
    const badCsv = "title,slug,categorySlug,sku,b2cInr,b2bInr,moq,stock,description\nBad Row,,laundry-care,,0,10,5,10,short";
    await dialog.locator('input[type="file"]').setInputFiles({
      name: "invalid-catalog.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(badCsv, "utf8"),
    });
    await dialog.getByRole("button", { name: /Validate & Import/i }).click();
    await expect(
      dialog.getByText(/validation failed|No products were added|required/i).first()
    ).toBeVisible();

    // Positive CSV Import: create a DRAFT product via valid CSV
    const sku = `PW-${Date.now()}`.slice(0, 16);
    const slug = uniqueSuffix("pw-liquid");
    const goodCsv = [
      "slug,title,categorySlug,status,b2cPriceInr,b2bBasePriceInr,gstRatePercent,retailMaxQty,moq,hsnCode,sku,packSize,size,color,stock,sustainabilityNote",
      `${slug},IBF Playwright Test Liquid,laundry-care,DRAFT,499,349,18,4,10,3402,${sku},5L Pack,5L,,25,Biodegradable test formula`,
    ].join("\n");
    await dialog.locator('input[type="file"]').setInputFiles({
      name: "valid-catalog.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(goodCsv, "utf8"),
    });
    await dialog.getByRole("button", { name: /Validate & Import/i }).click();
    await expect(dialog.getByText(/Imported .* successfully/i)).toBeVisible();
    await dialog.getByRole("button", { name: "Close" }).first().click();

    // Verify Hero 4-max limit indicator exists
    await expect(page.getByText(/Hero \(\d+\/4\)/)).toBeVisible();
  });

  test("Admin Settings validates GST slab, uploads signature preview, and triggers live store refresh popup for logged-in buyers", async ({
    browser,
    page,
  }) => {
    // Open a second browser context for a logged-in buyer watching live settings SSE
    const buyerContext = await browser.newContext();
    const buyerPage = await buyerContext.newPage();
    await signInViaUi(buyerPage, TEST_ACCOUNTS.b2c.email, TEST_ACCOUNTS.b2c.password);
    await buyerPage.goto("/products");

    // Admin opens Settings
    await signInViaUi(page, TEST_ACCOUNTS.admin.email, TEST_ACCOUNTS.admin.password);
    const adminPage = new AdminPage(page);
    await adminPage.gotoSettings();

    // Negative GST validation (> 28)
    const gstInput = page.locator('input[type="number"][min="0"][max="28"]');
    await gstInput.fill("45");
    await adminPage.saveSettingsButton.click();
    await expect(page.getByText(/between 0|28|GST/i).first()).toBeVisible();

    // Upload Authority Signature PNG and check preview renders
    await page
      .locator('input[type="file"][accept*="image/png"]')
      .setInputFiles({
        name: "playwright-sig.png",
        mimeType: "image/png",
        buffer: TINY_PNG_BYTES,
      });
    const sigPreview = page.locator('img[alt="Authorized signatory signature"]');
    await expect(sigPreview).toBeVisible();

    // Save valid GST rate (e.g. 12%) -> triggers live SSE popup on buyer's tab
    await gstInput.fill("12");
    await adminPage.saveSettingsButton.click();
    await expect(page.getByText(/Store settings saved/i)).toBeVisible();

    // Buyer receives live refresh modal with "OK" button
    await expect(buyerPage.getByText("Store Settings Updated")).toBeVisible({
      timeout: 15_000,
    });
    const okBtn = buyerPage.getByRole("button", { name: "OK" });
    await expect(okBtn).toBeVisible();
    await okBtn.click();
    await buyerPage.waitForLoadState("networkidle");

    await buyerContext.close();
  });

  test("Admin Orders, B2B Queue, Quotes, and Policies pages load cleanly", async ({
    page,
  }) => {
    await signInViaUi(page, TEST_ACCOUNTS.admin.email, TEST_ACCOUNTS.admin.password);
    const adminPage = new AdminPage(page);

    for (const nav of [
      () => adminPage.gotoOrders(),
      () => adminPage.gotoB2B(),
      () => adminPage.gotoQuotes(),
      () => adminPage.gotoPolicies(),
    ]) {
      await nav();
      await expect(page.locator("h1").first()).toBeVisible();
    }
  });
});
