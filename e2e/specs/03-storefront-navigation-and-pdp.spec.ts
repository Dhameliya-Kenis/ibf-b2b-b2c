import { devices, expect, test } from "@playwright/test";
import { signInViaUi } from "../fixtures/auth";
import { STOREFRONT_ROUTES, TEST_ACCOUNTS } from "../fixtures/test-data";
import { ProductDetailPage } from "../pages/ProductDetailPage";
import { StorefrontPage } from "../pages/StorefrontPage";

test.describe("Storefront UI, Guest Auth Toast, Catalog, PDP & Mobile Responsiveness", () => {
  test("All storefront & policy SSR routes render cleanly with new IBF logo & dynamic GSTIN", async ({
    page,
  }) => {
    const storefront = new StorefrontPage(page);

    for (const route of STOREFRONT_ROUTES) {
      const res = await page.goto(route);
      expect(res?.status(), `Route ${route} failed`).toBeLessThan(400);
      await expect(storefront.navbarBrand.first()).toBeVisible();
      await expect(storefront.footer).toContainText("Ilentine Beltin Filtec");
      await expect(storefront.footer.locator('img[src="/images/ibf-logo.png"]')).toBeVisible();
      await expect(storefront.footer).toContainText("GSTIN:");
    }
  });

  test("Guest Quick Add triggers 'Sign in required to proceed' toast below Sign in and redirects on click", async ({
    page,
  }) => {
    const storefront = new StorefrontPage(page);
    await storefront.gotoCatalog();

    // Click Quick Add as an unauthenticated visitor
    const quickAddBtn = page.getByRole("button", { name: /Quick Add/i }).first();
    await expect(quickAddBtn).toBeVisible();
    await quickAddBtn.click();

    // Verify exact message and positioning directly under Sign in button
    const toast = storefront.authToast;
    await expect(toast).toBeVisible();
    await expect(toast).toContainText("Sign in required to proceed");

    const signInBox = await storefront.signInButton.boundingBox();
    const toastBox = await toast.boundingBox();
    expect(signInBox).not.toBeNull();
    expect(toastBox).not.toBeNull();
    if (signInBox && toastBox) {
      expect(toastBox.y).toBeGreaterThan(signInBox.y);
      const signInCenterX = signInBox.x + signInBox.width / 2;
      const toastCenterX = toastBox.x + toastBox.width / 2;
      expect(Math.abs(toastCenterX - signInCenterX)).toBeLessThan(80);
    }

    // Clicking the toast redirects to /login?callbackUrl=...
    await toast.click();
    await page.waitForURL((url) => url.pathname === "/login");
  });

  test("Catalog filtering, search positive/negative, and PDP B2C vs B2B behavior", async ({
    page,
  }) => {
    const storefront = new StorefrontPage(page);
    await storefront.gotoCatalog();

    // Positive search
    const searchInput = page.getByPlaceholder(/Search cloth wash/i);
    await searchInput.fill("Cloth");
    await page.getByRole("button", { name: "Filter" }).click();
    await expect(page.locator("a[href^='/products/']").first()).toBeVisible();

    // Negative search -> zero results
    await searchInput.fill("NONEXISTENT_XYZ_99999");
    await page.getByRole("button", { name: "Filter" }).click();
    await expect(page.getByText(/No matching liquid products found/i)).toBeVisible();

    // Get first product slug via API
    const prodJson = await (await page.request.get("/api/v1/products")).json();
    const slug = prodJson.products[0].slug as string;

    // B2C PDP checks: retail cap enforced & Bulk Quantity Inquiry hidden
    await signInViaUi(page, TEST_ACCOUNTS.b2c.email, TEST_ACCOUNTS.b2c.password);
    const pdp = new ProductDetailPage(page);
    await pdp.goto(slug);

    await expect(page.getByText(/Retail quantity limit:/i)).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Bulk Quantity Inquiry/i })
    ).toBeHidden();

    // Sign out & sign in as Approved B2B: dual tiers + Bulk Quantity Inquiry visible + validation
    await page.locator("header").getByRole("button", { name: /Sign out/i }).first().click();
    await page.waitForLoadState("networkidle");
    await signInViaUi(
      page,
      TEST_ACCOUNTS.b2bApproved.email,
      TEST_ACCOUNTS.b2bApproved.password
    );
    await pdp.goto(slug);

    await expect(pdp.wholesaleTiersHeading).toBeVisible();
    const inquiryBtn = page.getByRole("button", {
      name: /Bulk Quantity Inquiry/i,
    });
    await expect(inquiryBtn).toBeVisible();
    await inquiryBtn.click();

    // Negative: submit below min qty (2 < 5) and empty email
    const dialog = page.getByRole("dialog");
    await dialog.locator('input[type="email"]').fill("bad-email");
    await dialog.locator('input[type="number"]').first().fill("2");
    await dialog.getByRole("button", { name: /Submit Bulk Inquiry/i }).click();
    await expect(dialog.getByText(/Enter a valid email|Minimum|5/i).first()).toBeVisible();
  });

  test("Mobile viewport (390x844) renders storefront without horizontal overflow", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      ...devices["Pixel 5"],
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    const storefront = new StorefrontPage(page);

    const prodJson = await (await page.request.get("/api/v1/products")).json();
    const slug = prodJson.products[0].slug as string;

    for (const path of ["/", "/products", `/products/${slug}`, "/login"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await storefront.expectCleanMobileLayout();
    }

    await context.close();
  });
});
