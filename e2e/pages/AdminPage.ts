import { type Page } from "@playwright/test";

export class AdminPage {
  constructor(private readonly page: Page) {}

  async gotoCatalog() {
    await this.page.goto("/admin");
  }

  async gotoOrders() {
    await this.page.goto("/admin/orders");
  }

  async gotoB2B() {
    await this.page.goto("/admin/b2b");
  }

  async gotoQuotes() {
    await this.page.goto("/admin/quotes");
  }

  async gotoPolicies() {
    await this.page.goto("/admin/policies");
  }

  async gotoSettings() {
    await this.page.goto("/admin/settings");
  }

  get searchInput() {
    return this.page.getByPlaceholder("Search title, slug, or SKU...");
  }

  get addProductButton() {
    return this.page.getByRole("button", { name: /Add Product/i });
  }

  get importCsvButton() {
    return this.page.getByRole("button", { name: /Import/i }).first();
  }

  get saveSettingsButton() {
    return this.page.getByRole("button", { name: /Save Store Settings/i });
  }
}
