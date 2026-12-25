import crypto from "crypto";
import { afterEach, describe, expect, it } from "vitest";
import {
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from "@/lib/server/razorpay";

describe("Razorpay HMAC-SHA256 Signature Verification", () => {
  const originalKeySecret = process.env.RAZORPAY_KEY_SECRET;
  const originalWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

  afterEach(() => {
    process.env.RAZORPAY_KEY_SECRET = originalKeySecret;
    process.env.RAZORPAY_WEBHOOK_SECRET = originalWebhookSecret;
  });

  it("verifies valid checkout payment signature and rejects tampered ones", () => {
    process.env.RAZORPAY_KEY_SECRET = "test_key_secret_123";
    const orderId = "order_ABC123";
    const paymentId = "pay_XYZ789";

    const validSig = crypto
      .createHmac("sha256", "test_key_secret_123")
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    expect(
      verifyRazorpayCheckoutSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: validSig,
      })
    ).toBe(true);

    expect(
      verifyRazorpayCheckoutSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: "0".repeat(validSig.length),
      })
    ).toBe(false);
  });

  it("verifies raw-body webhook signature and rejects modified payload", () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_999";
    const rawBody = JSON.stringify({ event: "payment.captured" });
    const sig = crypto
      .createHmac("sha256", "whsec_test_999")
      .update(rawBody)
      .digest("hex");

    expect(verifyRazorpayWebhookSignature(rawBody, sig)).toBe(true);
    expect(
      verifyRazorpayWebhookSignature(
        JSON.stringify({ event: "payment.captured", tampered: true }),
        sig
      )
    ).toBe(false);
  });
});
