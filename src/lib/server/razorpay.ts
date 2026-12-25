import crypto from "crypto";
import Razorpay from "razorpay";
import { isHostedProduction } from "./env";

export function isRazorpayConfigured(): boolean {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  return Boolean(
    keyId &&
      keySecret &&
      !keyId.includes("replace_me") &&
      !keySecret.includes("replace_with")
  );
}

/**
 * Sandbox payment bypass (DEV_TEST_SIGNATURE) is strictly restricted to
 * non-hosted local development / localhost testing.
 */
export function isSandboxPaymentAllowed(): boolean {
  if (isRazorpayConfigured()) return false;
  if (isHostedProduction()) return false;
  if (process.env.ALLOW_RAZORPAY_SANDBOX === "true") return true;
  if (process.env.NODE_ENV !== "production") return true;
  const nextAuthUrl = process.env.NEXTAUTH_URL || "";
  return (
    nextAuthUrl.includes("localhost") || nextAuthUrl.includes("127.0.0.1")
  );
}

export function getRazorpayClient(): Razorpay | null {
  if (!isRazorpayConfigured()) {
    return null;
  }
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID!,
    key_secret: process.env.RAZORPAY_KEY_SECRET!,
  });
}

export function verifyRazorpayCheckoutSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(params.razorpaySignature.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
