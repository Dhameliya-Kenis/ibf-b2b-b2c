import { expect, test } from "@playwright/test";
import { signInViaUi } from "../fixtures/auth";
import { NEGATIVE_INPUTS, TEST_ACCOUNTS, uniqueGstin, uniqueSuffix } from "../fixtures/test-data";
import { B2BPortalPage } from "../pages/B2BPortalPage";

test.describe("B2B Wholesale Onboarding & Buyer Account Validation", () => {
  test("B2B Onboarding enforces strict GSTIN/state/address validation, confirmation No/Yes, and no /admin path leaks", async ({
    page,
  }) => {
    // Register a fresh buyer so B2B onboarding state starts at NONE
    const email = `${uniqueSuffix("b2b-applicant")}@example.com`;
    await page.request.post("/api/v1/auth/register", {
      data: {
        name: "Kiran Patel",
        email,
        password: "StrongPass123",
        phone: "9898989898",
      },
    });

    await signInViaUi(page, email, "StrongPass123");
    const b2b = new B2BPortalPage(page);
    await b2b.goto();

    // Negative: submit invalid GSTIN & missing fields
    await b2b.companyNameInput.fill("12345");
    await b2b.gstinInput.fill(NEGATIVE_INPUTS.invalidGstins[0]);
    await b2b.contactPhoneInput.fill("12345");
    await b2b.billingLine1Input.fill("Hi");
    await b2b.cityInput.fill("123");
    await b2b.pinInput.fill("12");
    await page.getByRole("button", { name: /Submit Wholesale GST Application/i }).click();

    await expect(page.getByText(/valid legal company name/i).first()).toBeVisible();
    await expect(page.getByText(/valid 15-character Indian GSTIN/i).first()).toBeVisible();
    await expect(page.getByText(/valid 10-digit Indian mobile/i).first()).toBeVisible();
    await expect(page.getByText(/at least 5 characters/i).first()).toBeVisible();
    await expect(page.getByText(/valid 6-digit Indian PIN code/i).first()).toBeVisible();

    // Negative: GSTIN prefix mismatch (24 Gujarat prefix vs 27 Maharashtra selected state)
    await b2b.companyNameInput.fill("Narmada Industrial Cleaners LLP");
    await b2b.gstinInput.fill("24AABCN1234F1Z5");
    await page.locator("select").first().selectOption("27");
    await b2b.contactPhoneInput.fill("9898989898");
    await b2b.billingLine1Input.fill("Plot 101 GIDC Ankleshwar");
    await b2b.cityInput.fill("Ankleshwar");
    await b2b.pinInput.fill("393001");
    await page.getByRole("button", { name: /Submit Wholesale GST Application/i }).click();

    await expect(page.getByText(/must match GSTIN state prefix/i).first()).toBeVisible();

    // Positive: fix state to 24 with a fresh unique GSTIN -> Confirmation modal opens
    const validUniqueGstin = uniqueGstin("24");
    await b2b.gstinInput.fill(validUniqueGstin);
    await page.locator("select").first().selectOption("24");
    await page.getByRole("button", { name: /Submit Wholesale GST Application/i }).click();
    await expect(
      page.getByRole("heading", { name: /Confirm Wholesale Application/i })
    ).toBeVisible();

    // Negative confirmation action: clicking "No" closes dialog without submitting
    await page.getByRole("button", { name: /^No$/i }).click();
    await expect(b2b.companyNameInput).toHaveValue("Narmada Industrial Cleaners LLP");

    // Positive confirmation action: clicking "Yes, Submit Application" submits and resets form
    await page.getByRole("button", { name: /Submit Wholesale GST Application/i }).click();
    await page.getByRole("button", { name: /Yes, Submit Application/i }).click();

    await expect(
      page.getByText(/Application Pending Admin Verification/i)
    ).toBeVisible();
    // Ensure internal admin route path is NOT leaked to customer
    await expect(page.locator("main")).not.toContainText("/admin/b2b");
    await expect(b2b.companyNameInput).toHaveValue("");
  });

  test("Account page enforces Address positive & negative validation", async ({
    page,
  }) => {
    await signInViaUi(page, TEST_ACCOUNTS.b2c.email, TEST_ACCOUNTS.b2c.password);
    await page.goto("/account");

    await page.getByRole("button", { name: /Add Address/i }).click();

    // Negative submit with empty/invalid fields
    await page.getByPlaceholder("Warehouse 2").fill("A");
    await page.getByPlaceholder("Rohan Verma").fill("123Bad");
    await page.getByRole("button", { name: /Save Address/i }).click();
    await expect(page.getByText(/Address label is required|at least 2/i).first()).toBeVisible();
    await expect(page.getByText(/Name must start with a letter/i).first()).toBeVisible();

    // Positive address creation
    const uniqueLabel = uniqueSuffix("Depot");
    await page.getByPlaceholder("Warehouse 2").fill(uniqueLabel);
    await page.getByPlaceholder("Rohan Verma").fill("Maya Kulkarni");
    await page.getByPlaceholder("9876522334").fill("9811144556");
    await page.getByPlaceholder("Plot 4, Industrial Area").fill("Plot 42 MIDC Bhosari");
    await page.getByPlaceholder("Pune").fill("Pune");
    await page.getByPlaceholder("411001").fill("411026");
    await page.getByRole("button", { name: /Save Address/i }).click();

    await expect(page.getByText(uniqueLabel)).toBeVisible();
  });
});
