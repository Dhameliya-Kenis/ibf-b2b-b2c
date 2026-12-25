import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { jwtVerify } from "jose";

async function resolveMiddlewareRole(req: NextRequest): Promise<string | null> {
  const authHeader = req.headers.get("authorization");
  const secret = process.env.NEXTAUTH_SECRET;

  if (authHeader?.startsWith("Bearer ") && secret) {
    try {
      const { payload } = await jwtVerify(
        authHeader.slice(7).trim(),
        new TextEncoder().encode(secret)
      );
      return typeof payload.role === "string" ? payload.role : null;
    } catch {
      return null;
    }
  }

  const token = await getToken({ req, secret });
  return typeof token?.role === "string" ? token.role : null;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isAdminApi = pathname.startsWith("/api/v1/admin");
  const isAdminPage = pathname.startsWith("/admin");

  if (!isAdminApi && !isAdminPage) {
    return NextResponse.next();
  }

  const role = await resolveMiddlewareRole(req);

  if (!role) {
    if (isAdminApi) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (role !== "ADMIN") {
    if (isAdminApi) {
      return NextResponse.json(
        { error: "Admin role required" },
        { status: 403 }
      );
    }
    return NextResponse.redirect(new URL("/", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/api/v1/admin/:path*"],
};
