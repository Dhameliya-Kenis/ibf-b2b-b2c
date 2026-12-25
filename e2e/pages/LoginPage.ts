import { expect, type Page } from "@playwright/test";

export class LoginPage {
  constructor(private readonly page: Page) {}

  async goto(callbackUrl?: string) {
    const qs = callbackUrl
      ? `?callbackUrl=${encodeURIComponent(callbackUrl)}`
      : "";
    await this.page.goto(`/login${qs}`);
  }

  get signInTab() {
    return this.page.getByRole("button", { name: "Sign In" }).first();
  }

  get signUpTab() {
    return this.page.getByRole("button", { name: "Sign Up" }).first();
  }

  get emailInput() {
    return this.page.getByPlaceholder("you@company.in");
  }

  get passwordInput() {
    return this.page.locator('input[type="password"]');
  }

  get fullNameInput() {
    return this.page.getByPlaceholder("Maya Kulkarni");
  }

  get phoneInput() {
    return this.page.getByPlaceholder("9811144556");
  }

  get submitButton() {
    return this.page.locator('form button[type="submit"]');
  }

  get demoAccountsHeading() {
    return this.page.getByText("IBF Demo Accounts (One-Click Fill)");
  }

  async switchToSignUp() {
    await this.signUpTab.click();
    await expect(this.fullNameInput).toBeVisible();
  }

  async switchToSignIn() {
    await this.signInTab.click();
    await expect(this.fullNameInput).toBeHidden();
  }

  async toggleDemoAccountsWithShortcut() {
    await this.page.keyboard.press("Control+m");
  }
}
