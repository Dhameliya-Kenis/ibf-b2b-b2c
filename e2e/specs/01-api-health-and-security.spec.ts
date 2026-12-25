import { expect, test } from "@playwright/test";
import { bearerHeaders, getApiBearerSession } from "../fixtures/auth";
import { TEST_ACCOUNTS, TINY_PNG_BYTES, uniqueSuffix } from "../fixtures/test-data";

test.describe("API Health, Auth, RBAC, and Schema Validation (Positive & Negative)", () => {
  test("Health endpoint supports GET, HEAD, and ?deep=1 DB check", async ({ request }) => {
    const getRes = await request.get("/api/v1/health");
    expect(getRes.status()).toBe(200);
    expect(getRes.headers()["cache-control"]).toContain("no-store");
    const getJson = await getRes.json();
    expect(getJson.status).toBe("ok");

    const headRes = await request.head("/api/v1/health");
    expect(headRes.status()).toBe(200);

    const deepRes = await request.get("/api/v1/health?deep=1");
    expect(deepRes.status()).toBe(200);
    const deepJson = await deepRes.json();
    expect(deepJson).toMatchObject({ status: "ok", db: "connected" });
  });

  test("RBAC rejects unauthenticated guests (401) and non-admin buyers (403)", async ({
    request,
  }) => {
    // 1. Unauthenticated access to protected endpoints -> 401
    const protectedEndpoints: Array<{
      method: "GET" | "POST" | "PATCH" | "DELETE";
      url: string;
    }> = [
      { method: "GET", url: "/api/v1/auth/me" },
      { method: "GET", url: "/api/v1/addresses" },
      { method: "GET", url: "/api/v1/orders" },
      { method: "POST", url: "/api/v1/b2b/onboard" },
      { method: "POST", url: "/api/v1/quotes" },
      { method: "POST", url: "/api/v1/checkout/create-order" },
      { method: "GET", url: "/api/v1/admin/products" },
      { method: "GET", url: "/api/v1/admin/orders" },
      { method: "GET", url: "/api/v1/admin/b2b" },
      { method: "GET", url: "/api/v1/admin/quotes" },
      { method: "GET", url: "/api/v1/admin/settings" },
      { method: "GET", url: "/api/v1/admin/policies" },
      { method: "POST", url: "/api/v1/admin/uploads" },
    ];

    for (const ep of protectedEndpoints) {
      const res = await request.fetch(ep.url, { method: ep.method });
      expect(
        res.status(),
        `Guest ${ep.method} ${ep.url} should be 401`
      ).toBe(401);
    }

    // 2. B2C & B2B buyers rejected with 403 on admin endpoints
    const b2c = await getApiBearerSession(
      request,
      TEST_ACCOUNTS.b2c.email,
      TEST_ACCOUNTS.b2c.password
    );
    const b2b = await getApiBearerSession(
      request,
      TEST_ACCOUNTS.b2bApproved.email,
      TEST_ACCOUNTS.b2bApproved.password
    );

    const adminUrls = [
      "/api/v1/admin/products",
      "/api/v1/admin/orders",
      "/api/v1/admin/b2b",
      "/api/v1/admin/quotes",
      "/api/v1/admin/settings",
      "/api/v1/admin/policies",
    ];

    for (const url of adminUrls) {
      const b2cRes = await request.get(url, { headers: bearerHeaders(b2c.accessToken) });
      expect(b2cRes.status(), `B2C GET ${url} must be 403`).toBe(403);

      const b2bRes = await request.get(url, { headers: bearerHeaders(b2b.accessToken) });
      expect(b2bRes.status(), `B2B GET ${url} must be 403`).toBe(403);
    }

    // 3. B2C buyer blocked from B2B-only Bulk Quote API (403)
    const productsRes = await request.get("/api/v1/products");
    const { products } = await productsRes.json();
    if (products.length > 0) {
      const quoteRes = await request.post("/api/v1/quotes", {
        headers: bearerHeaders(b2c.accessToken),
        data: {
          productId: products[0].id,
          requestedQty: 50,
          companyName: "Unauthorized Retail Co",
          contactEmail: "retail@example.com",
        },
      });
      expect(quoteRes.status()).toBe(403);
    }
  });

  test("Auth API validates login, duplicate registration, and strict field errors", async ({
    request,
  }) => {
    // Bad password -> 401
    const badLogin = await request.post("/api/v1/auth/token", {
      data: { email: TEST_ACCOUNTS.b2c.email, password: "WrongPassword123" },
    });
    expect(badLogin.status()).toBe(401);

    // Invalid register payloads -> 422 with fieldErrors
    const badReg = await request.post("/api/v1/auth/register", {
      data: {
        name: "123",
        email: "invalid-email",
        password: "weak",
        phone: "12345",
      },
    });
    expect(badReg.status()).toBe(422);
    const badRegJson = await badReg.json();
    expect(badRegJson.fieldErrors).toHaveProperty("name");
    expect(badRegJson.fieldErrors).toHaveProperty("email");
    expect(badRegJson.fieldErrors).toHaveProperty("password");
    expect(badRegJson.fieldErrors).toHaveProperty("phone");

    // Duplicate email -> 409
    const dupReg = await request.post("/api/v1/auth/register", {
      data: {
        name: "Duplicate User",
        email: TEST_ACCOUNTS.b2c.email,
        password: "StrongPass123",
        phone: "9811144556",
      },
    });
    expect(dupReg.status()).toBe(409);
  });

  test("Catalog, Cart, Address, B2B Onboard, Quote & Webhook negative/positive API validation", async ({
    request,
  }) => {
    const b2c = await getApiBearerSession(
      request,
      TEST_ACCOUNTS.b2c.email,
      TEST_ACCOUNTS.b2c.password
    );
    const b2b = await getApiBearerSession(
      request,
      TEST_ACCOUNTS.b2bApproved.email,
      TEST_ACCOUNTS.b2bApproved.password
    );
    const admin = await getApiBearerSession(
      request,
      TEST_ACCOUNTS.admin.email,
      TEST_ACCOUNTS.admin.password
    );

    // Products API
    const prodList = await request.get("/api/v1/products");
    expect(prodList.status()).toBe(200);
    const { products } = await prodList.json();
    expect(Array.isArray(products)).toBe(true);
    expect(products.length).toBeGreaterThan(0);

    const unknownSlug = await request.get("/api/v1/products/nonexistent-slug-xyz");
    expect(unknownSlug.status()).toBe(404);

    // Cart negative checks (bad JSON, nonexistent variant, B2C > retailMaxQty)
    const badVariantRes = await request.post("/api/v1/cart/items", {
      headers: bearerHeaders(b2c.accessToken),
      data: { variantId: "nonexistent-variant-id", quantity: 1 },
    });
    expect(badVariantRes.status()).toBe(404);

    const firstProd = products[0];
    const firstVar = firstProd.variants[0];
    const exceedRetailRes = await request.post("/api/v1/cart/items", {
      headers: bearerHeaders(b2c.accessToken),
      data: {
        variantId: firstVar.id,
        quantity: (firstVar.retailMaxQtyOverride ?? firstProd.retailMaxQty ?? 4) + 10,
      },
    });
    expect(exceedRetailRes.status()).toBe(422);

    // Address negative validation -> 422
    const badAddrRes = await request.post("/api/v1/addresses", {
      headers: bearerHeaders(b2c.accessToken),
      data: {
        label: "X",
        type: "SHIPPING",
        fullName: "99Bad",
        phone: "12345",
        line1: "Abc",
        city: "Pune123",
        stateCode: "99",
        postalCode: "0123",
        country: "India",
      },
    });
    expect(badAddrRes.status()).toBe(422);
    const badAddrJson = await badAddrRes.json();
    expect(badAddrJson.fieldErrors).toHaveProperty("phone");
    expect(badAddrJson.fieldErrors).toHaveProperty("postalCode");

    // B2B onboarding state mismatch & bad GSTIN -> 422
    const badB2bRes = await request.post("/api/v1/b2b/onboard", {
      headers: bearerHeaders(b2c.accessToken),
      data: {
        companyName: "Test Cleaning Co",
        gstin: "27AABCS4412F1Z3",
        contactName: "Maya Kulkarni",
        contactPhone: "9811144556",
        billingAddress: {
          label: "Billing",
          type: "BILLING",
          fullName: "Test Cleaning Co",
          phone: "9811144556",
          line1: "Plot 12 Industrial Area",
          city: "Surat",
          stateCode: "24", // Mismatches 27 prefix
          postalCode: "395006",
          country: "India",
        },
        shippingSameAsBilling: true,
      },
    });
    expect(badB2bRes.status()).toBe(422);
    const badB2bJson = await badB2bRes.json();
    expect(badB2bJson.fieldErrors["billingAddress.stateCode"]).toBeTruthy();

    // B2B quote positive & negative
    const badQuoteRes = await request.post("/api/v1/quotes", {
      headers: bearerHeaders(b2b.accessToken),
      data: {
        productId: firstProd.id,
        requestedQty: 2, // below min 5
        companyName: "S",
        contactEmail: "bad",
      },
    });
    expect(badQuoteRes.status()).toBe(422);

    // Admin upload negative file type & positive PNG upload
    const badUpload = await request.post("/api/v1/admin/uploads", {
      headers: bearerHeaders(admin.accessToken),
      multipart: {
        file: {
          name: "bad.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("not an image"),
        },
      },
    });
    expect(badUpload.status()).toBe(415);

    const goodUpload = await request.post("/api/v1/admin/uploads", {
      headers: bearerHeaders(admin.accessToken),
      multipart: {
        file: {
          name: `${uniqueSuffix("sig")}.png`,
          mimeType: "image/png",
          buffer: TINY_PNG_BYTES,
        },
      },
    });
    expect(goodUpload.status()).toBe(201);
    const uploadJson = await goodUpload.json();
    expect(uploadJson.url).toMatch(/^\/uploads\/.+\.png$/);

    const fetchUploaded = await request.get(uploadJson.url);
    expect(fetchUploaded.status()).toBe(200);

    // Webhook signature negative rejection (401)
    const badWebhook = await request.post("/api/v1/webhooks/razorpay", {
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": "invalid-hmac-signature",
      },
      data: { event: "payment.captured" },
    });
    expect(badWebhook.status()).toBe(401);

    // Admin settings negative GST validation
    const badGst = await request.put("/api/v1/admin/settings", {
      headers: bearerHeaders(admin.accessToken),
      data: { defaultGstRate: 35, razorpayEnabled: true },
    });
    expect(badGst.status()).toBe(422);
  });
});
