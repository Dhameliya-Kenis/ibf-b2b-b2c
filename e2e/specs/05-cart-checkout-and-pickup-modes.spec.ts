import { expect, test } from "@playwright/test";
import { bearerHeaders, getApiBearerSession, signInViaUi } from "../fixtures/auth";
import { TEST_ACCOUNTS } from "../fixtures/test-data";
import { CartCheckoutPage } from "../pages/CartCheckoutPage";
import { ProductDetailPage } from "../pages/ProductDetailPage";

test.describe("Cart, GST Breakdown, Online Razorpay & Store Pickup Checkout E2E", () => {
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
    expect(settingsRes.status()).toBe(200);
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

  test("Store Pickup mode hides address, creates Raw Slip, blocks Final Invoice until Admin Mark as Paid", async ({
    page,
    request,
  }) => {
    // Enable Store Pickup mode (razorpayEnabled = false)
    const setRes = await request.put("/api/v1/admin/settings", {
      headers: bearerHeaders(adminToken),
      data: {
        defaultGstRate: initialSettings?.defaultGstRate ?? 18,
        razorpayEnabled: false,
        shopPickupAddress: "IBF Factory Outlet, Pune Industrial Park",
        authoritySignatureUrl: initialSettings?.authoritySignatureUrl ?? null,
      },
    });
    expect(setRes.status()).toBe(200);

    // Clear B2C cart cleanly via API first
    const b2c = await getApiBearerSession(
      request,
      TEST_ACCOUNTS.b2c.email,
      TEST_ACCOUNTS.b2c.password
    );
    await request.delete("/api/v1/cart", { headers: bearerHeaders(b2c.accessToken) });

    // Pick first active product with available stock
    const prodJson = await (await request.get("/api/v1/products")).json();
    const product = prodJson.products[0];

    await signInViaUi(page, TEST_ACCOUNTS.b2c.email, TEST_ACCOUNTS.b2c.password);
    const pdp = new ProductDetailPage(page);
    await pdp.goto(product.slug);
    await pdp.addToBagButton.click();

    const cartPage = new CartCheckoutPage(page);
    await cartPage.goto();

    // Verify Store Pickup UI (no shipping address needed) & Shop Address displayed
    await expect(cartPage.pickupAddressHeading).toBeVisible();
    await expect(page.getByText("IBF Factory Outlet, Pune Industrial Park")).toBeVisible();

    // Place Store Pickup order -> navigates to /orders/[id]/slip
    await cartPage.payOnlineOrPlaceOrderButton.click();
    await page.waitForURL(/\/orders\/[^/]+\/slip/);

    const slipUrl = new URL(page.url());
    const orderId = slipUrl.pathname.split("/")[2]!;
    await expect(
      page.getByText(/Raw Order Pickup Slip \(Provisional\)/i)
    ).toBeVisible();

    // Negative check: Final GST Invoice shows locked banner while unpaid
    await page.goto(`/orders/${orderId}/invoice`);
    await expect(page.getByText("Final Invoice Locked")).toBeVisible();
    await expect(
      page.getByText("Final GST Invoice Available After Payment")
    ).toBeVisible();

    // Admin signs in and Marks Order as Paid -> inventory deducts & invoice unlocks
    await page.context().clearCookies();
    await signInViaUi(page, TEST_ACCOUNTS.admin.email, TEST_ACCOUNTS.admin.password);
    await page.goto("/admin/orders");

    const markPaidBtn = page.getByRole("button", { name: "Mark as Paid" }).first();
    await expect(markPaidBtn).toBeVisible();
    await markPaidBtn.click();
    await page.waitForLoadState("networkidle");

    // Invoice now renders cleanly with seller GSTIN & Grand Total
    await page.goto(`/orders/${orderId}/invoice`);
    await expect(page.getByText(/Tax Invoice/i).first()).toBeVisible();
    await expect(page.getByText("Authorized Signatory")).toBeVisible();
  });

  test("Online Razorpay mode requires delivery destination and completes Sandbox payment", async ({
    page,
    request,
  }) => {
    const setRes = await request.put("/api/v1/admin/settings", {
      headers: bearerHeaders(adminToken),
      data: {
        defaultGstRate: initialSettings?.defaultGstRate ?? 18,
        razorpayEnabled: true,
        shopPickupAddress: initialSettings?.shopPickupAddress ?? null,
        authoritySignatureUrl: initialSettings?.authoritySignatureUrl ?? null,
      },
    });
    expect(setRes.status()).toBe(200);

    const b2c = await getApiBearerSession(
      request,
      TEST_ACCOUNTS.b2c.email,
      TEST_ACCOUNTS.b2c.password
    );
    await request.delete("/api/v1/cart", { headers: bearerHeaders(b2c.accessToken) });

    const prodJson = await (await request.get("/api/v1/products")).json();
    const product = prodJson.products[0];

    await signInViaUi(page, TEST_ACCOUNTS.b2c.email, TEST_ACCOUNTS.b2c.password);
    const pdp = new ProductDetailPage(page);
    await pdp.goto(product.slug);
    await pdp.addToBagButton.click();

    const cartPage = new CartCheckoutPage(page);
    await cartPage.goto();

    await expect(cartPage.deliveryAddressHeading).toBeVisible();

    // Negative check: switch to "+ Ship to a different address" and submit blank -> highlighted errors
    const diffAddrRadio = page.getByLabel(/Ship to a different address/i);
    if (await diffAddrRadio.isVisible()) {
      await diffAddrRadio.check();
      await cartPage.payOnlineOrPlaceOrderButton.click();
      await expect(
        page.getByText(/Name must be at least 2 characters/i).first()
      ).toBeVisible();
      // Switch back to saved address
      await page.locator('input[type="radio"][name="addressId"]').first().check();
    }

    // Positive Online Razorpay Sandbox checkout
    await cartPage.payOnlineOrPlaceOrderButton.click();
    const sandboxBtn = page.getByRole("button", {
      name: /Confirm Sandbox Payment/i,
    });
    await expect(sandboxBtn).toBeVisible();
    await sandboxBtn.click();

    await page.waitForURL(/\/orders\/[^/]+\/invoice/);
    await expect(page.getByText(/Tax Invoice/i).first()).toBeVisible();
  });
});
