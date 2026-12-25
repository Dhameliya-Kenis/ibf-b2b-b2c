import { type Page } from "@playwright/test";

export class CartCheckoutPage {
  constructor(private readonly page: Page) {}

  async goto() {
    await this.page.goto("/cart");
  }

  get placeOrderButton() {
    return this.page.locator('#checkout-form button[type="submit"], button[form="checkout-form"]');
  }

  get payOnlineOrPlaceOrderButton() {
    return this.page.getByRole("button", {
      name: /Pay .*Razorpay|Place Store Pickup Order|Complete Order/i,
    });
  }

  get pickupAddressHeading() {
    return this.page.getByText(/Store Pickup & Pay at Counter/i);
  }

  get deliveryAddressHeading() {
    return this.page.getByText(/Delivery Destination/i);
  }
}
