import type { NextAuthOptions } from "next-auth";
import { getServerSession } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "./prisma";
import type { B2BApprovalStatus, UserRole } from "@/lib/core/types";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  b2bStatus: B2BApprovalStatus;
  companyName?: string | null;
  gstin?: string | null;
  b2bStateCode?: string | null;
}

function getSecretKey(): Uint8Array {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) {
    throw new Error("NEXTAUTH_SECRET environment variable is required.");
  }
  return new TextEncoder().encode(secret);
}

export async function signMobileAccessToken(user: AuthUser): Promise<string> {
  return new SignJWT({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    b2bStatus: user.b2bStatus,
    companyName: user.companyName ?? null,
    gstin: user.gstin ?? null,
    b2bStateCode: user.b2bStateCode ?? null,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function verifyBearerToken(
  token: string
): Promise<AuthUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (typeof payload.sub === "string" && payload.sub.length > 0) {
      return {
        id: payload.sub,
        email: (payload.email as string) ?? "",
        name: (payload.name as string) ?? "",
        role: (payload.role as UserRole) ?? "CUSTOMER_B2C",
        b2bStatus: (payload.b2bStatus as B2BApprovalStatus) ?? "NONE",
        companyName: (payload.companyName as string | null) ?? null,
        gstin: (payload.gstin as string | null) ?? null,
        b2bStateCode: (payload.b2bStateCode as string | null) ?? null,
      };
    }
    return null;
  } catch {
    return null;
  }
}

const freshUserCache = new Map<
  string,
  { user: AuthUser | null; expiresAt: number }
>();

export function invalidateAuthUserCache(userId?: string) {
  if (userId) {
    freshUserCache.delete(userId);
  } else {
    freshUserCache.clear();
  }
}

export async function loadFreshAuthUser(
  userId: string,
  bypassCache = false
): Promise<AuthUser | null> {
  if (!bypassCache) {
    const cached = freshUserCache.get(userId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.user;
    }
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      b2bStatus: true,
      b2bProfile: {
        select: {
          companyName: true,
          gstin: true,
          stateCode: true,
        },
      },
    },
  });

  const result: AuthUser | null = user
    ? {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role as UserRole,
        b2bStatus: user.b2bStatus as B2BApprovalStatus,
        companyName: user.b2bProfile?.companyName ?? null,
        gstin: user.b2bProfile?.gstin ?? null,
        b2bStateCode: user.b2bProfile?.stateCode ?? null,
      }
    : null;

  freshUserCache.set(userId, {
    user: result,
    expiresAt: Date.now() + 30_000,
  });

  return result;
}

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60,
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    CredentialsProvider({
      name: "Email & Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password;
        if (!email || !password) return null;

        const user = await prisma.user.findUnique({
          where: { email },
          include: { b2bProfile: true },
        });
        if (!user) return null;

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          b2bStatus: user.b2bStatus,
          companyName: user.b2bProfile?.companyName ?? null,
          gstin: user.b2bProfile?.gstin ?? null,
          b2bStateCode: user.b2bProfile?.stateCode ?? null,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user) {
        const u = user as unknown as AuthUser;
        token.sub = u.id;
        token.email = u.email;
        token.name = u.name;
        token.role = u.role;
        token.b2bStatus = u.b2bStatus;
        token.companyName = u.companyName ?? null;
        token.gstin = u.gstin ?? null;
        token.b2bStateCode = u.b2bStateCode ?? null;
        token.refreshedAt = Date.now();
        return token;
      }

      const lastRefresh =
        typeof token.refreshedAt === "number" ? token.refreshedAt : 0;
      const shouldRefresh =
        trigger === "update" || Date.now() - lastRefresh > 120_000;

      if (token.sub && shouldRefresh) {
        const fresh = await loadFreshAuthUser(token.sub);
        if (fresh) {
          token.role = fresh.role;
          token.b2bStatus = fresh.b2bStatus;
          token.name = fresh.name;
          token.companyName = fresh.companyName ?? null;
          token.gstin = fresh.gstin ?? null;
          token.b2bStateCode = fresh.b2bStateCode ?? null;
          token.refreshedAt = Date.now();
        } else {
          // User no longer exists (e.g. DB re-seeded) -> clear stale subject
          delete token.sub;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        const su = session.user as unknown as AuthUser;
        su.id = token.sub;
        su.email = (token.email as string) ?? su.email ?? "";
        su.name = (token.name as string) ?? su.name ?? "";
        su.role = (token.role as UserRole) ?? "CUSTOMER_B2C";
        su.b2bStatus = (token.b2bStatus as B2BApprovalStatus) ?? "NONE";
        su.companyName = (token.companyName as string | null) ?? null;
        su.gstin = (token.gstin as string | null) ?? null;
        su.b2bStateCode = (token.b2bStateCode as string | null) ?? null;
      }
      return session;
    },
  },
  events: {
    async signIn({ user }) {
      try {
        if (!user?.id) return;
        const cookieStore = await cookies();
        const guestToken = cookieStore.get("ibf_guest_cart")?.value ?? null;
        if (!guestToken) return;
        const { mergeGuestCartIntoUserCart } = await import("./cart-service");
        await mergeGuestCartIntoUserCart(user.id, guestToken);
      } catch {
        // ignore if cookies not accessible in non-request context
      }
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};

/**
 * Fast zero-DB-query auth context for storefront SSR & read routes using the
 * signed JWT session cookie (falls back to DB lookup only for Bearer tokens).
 */
export async function getAuthContext(req?: Request): Promise<AuthUser | null> {
  if (req) {
    const authHeader = req.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      return verifyBearerToken(token);
    }
  }

  const session = await getServerSession(authOptions);
  const su = session?.user as unknown as Partial<AuthUser> | undefined;
  if (!su?.id) return null;

  return {
    id: su.id,
    email: su.email ?? "",
    name: su.name ?? "",
    role: su.role ?? "CUSTOMER_B2C",
    b2bStatus: su.b2bStatus ?? "NONE",
    companyName: su.companyName ?? null,
    gstin: su.gstin ?? null,
    b2bStateCode: su.b2bStateCode ?? null,
  };
}

/**
 * Fresh DB-verified auth context for sensitive mutations (checkout, B2B, admin).
 */
export async function getFreshAuthContext(
  req?: Request
): Promise<AuthUser | null> {
  const ctx = await getAuthContext(req);
  if (!ctx) return null;
  return loadFreshAuthUser(ctx.id);
}

export async function getOrCreateGuestToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get("ibf_guest_cart")?.value ?? null;
}
