function isLocalhostUrl(value: string | undefined): boolean {
  const normalized = value?.trim().toLowerCase() ?? "";
  return (
    normalized.startsWith("http://localhost") ||
    normalized.startsWith("https://localhost") ||
    normalized.startsWith("http://127.0.0.1") ||
    normalized.startsWith("https://127.0.0.1")
  );
}

/**
 * Returns true when the app is running inside a hosted production environment
 * (such as Render) rather than local development or a local production preview.
 * Hosted production must read exclusively from host environment variables and
 * never fall back to local/demo defaults.
 */
export function isHostedProduction(): boolean {
  if (
    process.env.RENDER === "true" ||
    Boolean(process.env.RENDER_SERVICE_ID?.trim())
  ) {
    return true;
  }

  if (process.env.NODE_ENV !== "production") {
    return false;
  }

  const nextAuthUrl = process.env.NEXTAUTH_URL?.trim();
  return Boolean(nextAuthUrl) && !isLocalhostUrl(nextAuthUrl);
}

function extractStateCodeFromGstin(gstin: string): string {
  const match = gstin.trim().match(/^(\d{2})[A-Z]{5}/i);
  return match?.[1] ?? "";
}

export interface SellerEnvConfig {
  legalName: string;
  gstin: string;
  stateCode: string;
  address: string;
  isHostedProduction: boolean;
}

/**
 * Resolves seller identity and tax jurisdiction strictly from runtime env vars.
 * Local/demo defaults are isolated to non-hosted runs only.
 */
export function getSellerEnvConfig(): SellerEnvConfig {
  const hosted = isHostedProduction();
  const envLegalName = process.env.SELLER_LEGAL_NAME?.trim() || "";
  const envGstin = process.env.SELLER_GSTIN?.trim().toUpperCase() || "";
  const envStateCode = process.env.WAREHOUSE_STATE_CODE?.trim() || "";
  const envAddress = process.env.SELLER_ADDRESS?.trim() || "";

  if (hosted) {
    return {
      legalName: envLegalName,
      gstin: envGstin,
      stateCode: envStateCode || extractStateCodeFromGstin(envGstin),
      address: envAddress,
      isHostedProduction: true,
    };
  }

  const gstin = envGstin || "27AABCI1234F1Z5";
  return {
    legalName: envLegalName || "Ilentine Beltin Filtec",
    gstin,
    stateCode: envStateCode || extractStateCodeFromGstin(gstin) || "27",
    address:
      envAddress || "Plot 18, Industrial Formulation Park, Maharashtra 411001",
    isHostedProduction: false,
  };
}

export function getRazorpayPublicKeyId(): string {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() || "";
  if (keyId) return keyId;
  return isHostedProduction() ? "" : "rzp_test_sandbox";
}

export function isSandboxPaymentAllowed(): boolean {
  return !isHostedProduction();
}
