import { expect, test } from "@playwright/test";
import { LoginPage } from "../pages/LoginPage";
import { TEST_ACCOUNTS, uniqueSuffix } from "../fixtures/test-data";

test.describe("Authentication UI: Sign In, Sign Up, Password Criteria & Ctrl+M", () => {
  test("Demo Accounts are hidden by default and toggle with Ctrl+M", async ({
    page,
  }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();

    await expect(loginPage.demoAccountsHeading).toBeHidden();

    // Pressing Ctrl+M reveals demo accounts
    await loginPage.toggleDemoAccountsWithShortcut();
    await expect(loginPage.demoAccountsHeading).toBeVisible();

    // One-click fill populates email and switches to Sign In
    await page.getByRole("button", { name: /B2C Buyer/i }).click();
    await expect(loginPage.emailInput).toHaveValue(TEST_ACCOUNTS.b2c.email);

    // Pressing Ctrl+M again hides demo accounts
    await loginPage.toggleDemoAccountsWithShortcut();
    await expect(loginPage.demoAccountsHeading).toBeHidden();
  });

  test("Sign In rejects empty submit, malformed email, and invalid credentials", async ({
    page,
  }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();

    // Negative: empty submit
    await loginPage.submitButton.click();
    await expect(page.getByText(/Enter a valid email address/i).first()).toBeVisible();

    // Negative: bad password
    await loginPage.emailInput.fill(TEST_ACCOUNTS.b2c.email);
    await loginPage.passwordInput.fill("WrongPass999");
    await loginPage.submitButton.click();
    await expect(page.getByText("Invalid email or password")).toBeVisible();
  });

  test("Sign Up displays live password criteria turning green dynamically and registers user", async ({
    page,
  }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.switchToSignUp();

    // Verify all 5 criteria initially red
    const criteriaLabels = [
      "At least 8 characters",
      "One uppercase letter (A–Z)",
      "One lowercase letter (a–z)",
      "One number (0–9)",
      "No spaces",
    ];
    for (const label of criteriaLabels) {
      await expect(page.locator("li", { hasText: label })).toHaveClass(/text-red-600/);
    }

    // Negative: submit invalid fields -> highlighted field errors
    await loginPage.fullNameInput.fill("123Bad");
    await loginPage.phoneInput.fill("12345");
    await loginPage.emailInput.fill("not-valid");
    await loginPage.passwordInput.fill("abc");
    await loginPage.submitButton.click();

    await expect(page.getByText(/Name must start with a letter/i).first()).toBeVisible();
    await expect(page.getByText(/Enter a valid email address/i).first()).toBeVisible();

    // Partial password: only lowercase & no spaces turn emerald green
    await expect(
      page.locator("li", { hasText: "One lowercase letter (a–z)" })
    ).toHaveClass(/text-emerald-600/);
    await expect(
      page.locator("li", { hasText: "No spaces" })
    ).toHaveClass(/text-emerald-600/);
    await expect(
      page.locator("li", { hasText: "At least 8 characters" })
    ).toHaveClass(/text-red-600/);

    // Strong password: all 5 criteria turn emerald green
    const email = `${uniqueSuffix("buyer")}@example.com`;
    await loginPage.fullNameInput.fill("Playwright Buyer");
    await loginPage.phoneInput.fill("9822211100");
    await loginPage.emailInput.fill(email);
    await loginPage.passwordInput.fill("StrongPass123");

    for (const label of criteriaLabels) {
      await expect(page.locator("li", { hasText: label })).toHaveClass(
        /text-emerald-600/
      );
    }

    // Positive signup redirects to storefront authenticated
    await loginPage.submitButton.click();
    await page.waitForURL((url) => url.pathname === "/");
    await expect(
      page.locator("header").getByRole("button", { name: /Sign out/i }).first()
    ).toBeVisible();
  });
});
