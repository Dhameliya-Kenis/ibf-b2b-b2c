import { expect, type APIRequestContext, type Page } from "@playwright/test";

export interface ApiAuthSession {
  accessToken: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    b2bStatus: string;
  };
}

/**
 * Authenticates via `/api/v1/auth/token` and returns a Bearer JWT + user profile
 * for isolated API positive/negative testing without touching browser cookies.
 */
export async function getApiBearerSession(
  request: APIRequestContext,
  email: string,
  password: string
): Promise<ApiAuthSession> {
  const res = await request.post("/api/v1/auth/token", {
    data: { email, password },
  });
  expect(res.status(), `Failed API login for ${email}`).toBe(200);
  return (await res.json()) as ApiAuthSession;
}

export function bearerHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
  };
}

/**
 * Signs in through the real `/login` NextAuth credentials UI so browser
 * cookies, CartContext, and SSE session state initialize identically to a user.
 */
export async function signInViaUi(
  page: Page,
  email: string,
  password: string,
  expectedPath = "/"
) {
  await page.goto("/login");
  await page.getByPlaceholder("you@company.in").fill(email);
  await page.getByPlaceholder("Enter your password").fill(password);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname === expectedPath, {
    timeout: 15_000,
  });
  await expect(
    page.locator("header").getByRole("button", { name: /Sign out/i }).first()
  ).toBeVisible({ timeout: 10_000 });
}

export async function signOutViaUi(page: Page) {
  const signOutBtn = page.getByRole("button", { name: /Sign out/i }).first();
  if (await signOutBtn.isVisible().catch(() => false)) {
    await signOutBtn.click();
    await page.waitForLoadState("networkidle");
  }
}
