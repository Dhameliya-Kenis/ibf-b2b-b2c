import { type Page } from "@playwright/test";

export class ProductDetailPage {
  constructor(private readonly page: Page) {}

  async goto(slug: string) {
    await this.page.goto(`/products/${slug}`);
  }

  get qtyInput() {
    return this.page.locator('input[type="number"]').first();
  }

  get increaseQtyButton() {
    return this.page.getByRole("button", { name: "Increase quantity" });
  }

  get decreaseQtyButton() {
    return this.page.getByRole("button", { name: "Decrease quantity" });
  }

  get addToBagButton() {
    return this.page.getByRole("button", { name: /Add to Bag/i });
  }

  get requestQuoteButton() {
    return this.page.getByRole("button", {
      name: /Request Custom Bulk Quote/i,
    });
  }

  get submitQuoteButton() {
    return this.page.getByRole("button", {
      name: /Submit Wholesale Quote Inquiry/i,
    });
  }

  get wholesaleTiersHeading() {
    return this.page.getByText(/Wholesale Tiers/i);
  }
}
