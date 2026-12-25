import { afterEach, describe, expect, it } from "vitest";
import {
  getRazorpayPublicKeyId,
  getSellerEnvConfig,
  isHostedProduction,
  isSandboxPaymentAllowed,
} from "../src/lib/server/env";

const ORIGINAL_ENV = { ...process.env };

function resetEnv(overrides: Record<string, string | undefined>) {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, ORIGINAL_ENV);
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

describe("Environment isolation (local vs Render production)", () => {
  afterEach(() => {
    resetEnv({});
  });

  it("treats local development and localhost production preview as non-hosted", () => {
    resetEnv({
      NODE_ENV: "development",
      RENDER: undefined,
      RENDER_SERVICE_ID: undefined,
      NEXTAUTH_URL: "http://localhost:3000",
    });
    expect(isHostedProduction()).toBe(false);

    resetEnv({
      NODE_ENV: "production",
      RENDER: undefined,
      RENDER_SERVICE_ID: undefined,
      NEXTAUTH_URL: "http://localhost:3000",
    });
    expect(isHostedProduction()).toBe(false);
  });

  it("detects Render hosted production and omits local fallback strings", () => {
    resetEnv({
      NODE_ENV: "production",
      RENDER: "true",
      NEXTAUTH_URL: "https://ibf-b2b-b2c.onrender.com",
      SELLER_LEGAL_NAME: undefined,
      SELLER_GSTIN: undefined,
      WAREHOUSE_STATE_CODE: undefined,
      SELLER_ADDRESS: undefined,
      NEXT_PUBLIC_RAZORPAY_KEY_ID: undefined,
    });

    expect(isHostedProduction()).toBe(true);
    const seller = getSellerEnvConfig();
    expect(seller.legalName).toBe("");
    expect(seller.gstin).toBe("");
    expect(seller.stateCode).toBe("");
    expect(seller.address).toBe("");
    expect(getRazorpayPublicKeyId()).toBe("");
    expect(isSandboxPaymentAllowed()).toBe(false);
  });

  it("reads Render production seller and GST variables strictly and derives stateCode from GSTIN", () => {
    resetEnv({
      NODE_ENV: "production",
      RENDER: "true",
      NEXTAUTH_URL: "https://ibf-b2b-b2c.onrender.com",
      SELLER_LEGAL_NAME: "Ilentine Beltin Filtec",
      SELLER_GSTIN: "24AABCI9999F1Z8",
      WAREHOUSE_STATE_CODE: undefined,
      SELLER_ADDRESS: "Surat Industrial Estate",
      NEXT_PUBLIC_RAZORPAY_KEY_ID: "rzp_live_123456",
    });

    const seller = getSellerEnvConfig();
    expect(seller.isHostedProduction).toBe(true);
    expect(seller.legalName).toBe("Ilentine Beltin Filtec");
    expect(seller.gstin).toBe("24AABCI9999F1Z8");
    expect(seller.stateCode).toBe("24");
    expect(seller.address).toBe("Surat Industrial Estate");
    expect(getRazorpayPublicKeyId()).toBe("rzp_live_123456");
  });
});
