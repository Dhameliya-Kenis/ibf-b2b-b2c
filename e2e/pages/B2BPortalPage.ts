import { type Page } from "@playwright/test";

export class B2BPortalPage {
  constructor(private readonly page: Page) {}

  async goto() {
    await this.page.goto("/b2b");
  }

  get companyNameInput() {
    return this.page.getByPlaceholder("Sapphire Hospitality LLP");
  }

  get gstinInput() {
    return this.page.getByPlaceholder("27AABCS4412F1Z3");
  }

  get contactPhoneInput() {
    return this.page.getByPlaceholder("9876522334");
  }

  get billingLine1Input() {
    return this.page.getByPlaceholder("Suite 304, Ballard Estate");
  }

  get cityInput() {
    return this.page.getByPlaceholder("Mumbai");
  }

  get pinInput() {
    return this.page.getByPlaceholder("400001");
  }

  get submitButton() {
    return this.page.getByRole("button", {
      name: /Submit Wholesale Application/i,
    });
  }

  get confirmYesButton() {
    return this.page.getByRole("button", { name: /^Yes/i });
  }

  get confirmNoButton() {
    return this.page.getByRole("button", { name: /^No/i });
  }
}
