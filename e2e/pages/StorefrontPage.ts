import { expect, type Page } from "@playwright/test";

export class StorefrontPage {
  constructor(private readonly page: Page) {}

  async gotoHome() {
    await this.page.goto("/");
  }

  async gotoCatalog(query = "") {
    await this.page.goto(query ? `/products${query}` : "/products");
  }

  get navbarBrand() {
    return this.page.locator("header").getByText("Ilentine Beltin Filtec");
  }

  get signInButton() {
    return this.page.locator("header").getByRole("link", { name: "Sign in" }).first();
  }

  get authToast() {
    return this.page.getByRole("alert").filter({
      hasText: "Sign in required to proceed",
    });
  }

  get footer() {
    return this.page.locator("footer");
  }

  async expectCleanMobileLayout() {
    const overflow = await this.page.evaluate(() => {
      return document.documentElement.scrollWidth - window.innerWidth;
    });
    expect(overflow, "Page should have zero horizontal overflow").toBeLessThanOrEqual(1);
  }
}
