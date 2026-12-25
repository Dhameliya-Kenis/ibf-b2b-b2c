"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import {
  Building2,
  ChevronDown,
  LogIn,
  Menu,
  ShieldCheck,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { useCart } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function Navbar() {
  const router = useRouter();
  const { data: session } = useSession();
  const { summary, setDrawerOpen, authToast, dismissAuthToast } = useCart();
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleToastNavigate = () => {
    if (!authToast) return;
    const target = `/login?callbackUrl=${encodeURIComponent(
      authToast.callbackUrl
    )}`;
    dismissAuthToast();
    setMobileOpen(false);
    router.push(target);
  };

  const renderAuthToastCard = (withDesktopCaret: boolean) => {
    if (!authToast) return null;
    return (
      <div
        key={authToast.id}
        role="alert"
        aria-live="assertive"
        tabIndex={0}
        onClick={handleToastNavigate}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleToastNavigate();
          }
        }}
        className="relative cursor-pointer rounded-sm border border-[#C85A32]/70 bg-[#1A1A1A] px-3 py-2.5 text-[#FAF9F6] shadow-2xl transition hover:border-[#C85A32] hover:bg-[#222222] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
      >
        {withDesktopCaret && (
          <span
            aria-hidden="true"
            className="absolute -top-1.5 left-1/2 -translate-x-1/2 h-3 w-3 rotate-45 border-l border-t border-[#C85A32]/70 bg-[#1A1A1A]"
          />
        )}
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-[#C85A32]/20 text-[#C85A32]">
            <LogIn className="h-3.5 w-3.5" />
          </div>
          <p className="min-w-0 flex-1 text-xs font-bold text-[#FAF9F6] sm:whitespace-nowrap">
            Sign in required to proceed
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              dismissAuthToast();
            }}
            aria-label="Dismiss notification"
            className="shrink-0 rounded-sm p-1 text-[#FAF9F6]/60 hover:bg-white/10 hover:text-[#FAF9F6] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  };

  const user = session?.user as
    | { name?: string; role?: string; b2bStatus?: string }
    | undefined;

  const isApprovedB2B =
    user?.role === "BUSINESS_B2B" && user?.b2bStatus === "APPROVED";
  const isPendingB2B =
    user?.role === "BUSINESS_B2B" && user?.b2bStatus === "PENDING";
  const isAdmin = user?.role === "ADMIN";

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E0D8] bg-[#FAF9F6]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-4 lg:gap-7 min-w-0">
          <Link
            href="/"
            className="flex items-center gap-2 sm:gap-2.5 text-[#1A1A1A] shrink-0"
          >
            <img
              src="/images/ibf-logo.png"
              alt="IBF — Ilentine Beltin Filtec"
              className="h-9 sm:h-10 w-auto rounded-sm object-contain"
            />
            <span className="inline-flex flex-col leading-none">
              <span className="font-[family-name:var(--font-jakarta)] text-sm sm:text-base lg:text-lg font-extrabold tracking-tight text-[#1A1A1A] whitespace-nowrap">
                Ilentine Beltin Filtec
              </span>
              <span className="mt-1 h-[2px] w-full rounded-full bg-[#D93855]" />
            </span>
          </Link>

          <nav className="hidden items-center md:gap-4 lg:gap-6 md:flex">
            <div
              className="relative"
              onMouseEnter={() => setMegaOpen(true)}
              onMouseLeave={() => setMegaOpen(false)}
            >
              <button
                type="button"
                onClick={() => setMegaOpen((o) => !o)}
                className="flex items-center gap-1 py-2 text-sm font-semibold text-[#1A1A1A] hover:text-[#2B4C3F] cursor-pointer"
              >
                Categories
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              {megaOpen && (
                <div className="absolute left-0 top-full w-64 rounded-sm border border-[#E2E0D8] bg-[#FAF9F6] p-4 shadow-xl">
                  <ul className="space-y-2.5 text-sm">
                    <li>
                      <Link
                        href="/products?category=laundry-care"
                        onClick={() => setMegaOpen(false)}
                        className="block font-medium text-[#1A1A1A] hover:text-[#2B4C3F]"
                      >
                        Laundry &amp; Cloth Liquids
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/products?category=dish-kitchen-care"
                        onClick={() => setMegaOpen(false)}
                        className="block font-medium text-[#1A1A1A] hover:text-[#2B4C3F]"
                      >
                        Dish &amp; Kitchen Care
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/products?category=surface-sanitization"
                        onClick={() => setMegaOpen(false)}
                        className="block font-medium text-[#1A1A1A] hover:text-[#2B4C3F]"
                      >
                        Floor &amp; Surface Cleaners
                      </Link>
                    </li>
                    <li className="border-t border-[#E2E0D8] pt-2">
                      <Link
                        href="/products"
                        onClick={() => setMegaOpen(false)}
                        className="block font-semibold text-[#2B4C3F]"
                      >
                        All Products →
                      </Link>
                    </li>
                  </ul>
                </div>
              )}
            </div>

            <Link
              href="/products"
              className="text-sm font-semibold text-[#1A1A1A] hover:text-[#2B4C3F] whitespace-nowrap"
            >
              Shop All
            </Link>
            <Link
              href="/b2b"
              className="flex items-center gap-1.5 text-sm font-semibold text-[#1A1A1A] hover:text-[#2B4C3F] whitespace-nowrap"
            >
              <Building2 className="h-3.5 w-3.5 text-[#2B4C3F]" />
              B2B Wholesale
            </Link>
            {isAdmin && (
              <Link
                href="/admin"
                className="flex items-center gap-1.5 rounded-sm bg-[#2B4C3F]/10 px-2.5 py-1 text-xs font-bold text-[#2B4C3F] hover:bg-[#2B4C3F]/20"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Admin Console
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {isApprovedB2B && (
            <Badge variant="forest" className="hidden sm:inline-flex">
              B2B Active
            </Badge>
          )}
          {isPendingB2B && (
            <Badge variant="terracotta" className="hidden sm:inline-flex">
              B2B Pending
            </Badge>
          )}

          {session ? (
            <div className="hidden items-center gap-2 md:flex">
              <Link href="/account">
                <Button variant="ghost" size="sm" className="gap-1.5">
                  <User className="h-4 w-4" />
                  <span className="max-w-[120px] truncate">
                    {user?.name?.split(" ")[0] || "Account"}
                  </span>
                </Button>
              </Link>
              <Button
                variant="outline"
                size="sm"
                onClick={() => signOut({ callbackUrl: "/" })}
              >
                Sign out
              </Button>
            </div>
          ) : (
            <div className="relative hidden md:block">
              <Link href="/login">
                <Button variant="outline" size="sm">
                  Sign in
                </Button>
              </Link>
              {authToast && (
                <div className="absolute left-1/2 -translate-x-1/2 top-full mt-3 w-max max-w-[260px] z-50">
                  {renderAuthToastCard(true)}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open supply bag"
            className="relative flex h-10 items-center gap-2 rounded-sm border border-[#E2E0D8] bg-white px-3 text-sm font-semibold text-[#1A1A1A] hover:bg-[#F3F1EA] cursor-pointer"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="tabular-nums font-mono text-xs">
              {summary?.itemCount ?? 0}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="p-2 text-[#1A1A1A] md:hidden"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {authToast && !session && (
        <div className="absolute inset-x-3 top-full mt-2 z-50 md:hidden">
          {renderAuthToastCard(false)}
        </div>
      )}

      {mobileOpen && (
        <div className="border-t border-[#E2E0D8] bg-[#FAF9F6] px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3">
            {session && (
              <div className="flex items-center justify-between rounded-sm border border-[#E2E0D8] bg-white px-3 py-2 text-xs">
                <span className="font-bold text-[#1A1A1A] truncate">
                  {user?.name || "Account"}
                </span>
                {isApprovedB2B && <Badge variant="forest">B2B Active</Badge>}
                {isPendingB2B && (
                  <Badge variant="terracotta">B2B Pending</Badge>
                )}
              </div>
            )}
            <Link
              href="/products"
              onClick={() => setMobileOpen(false)}
              className="py-1 text-sm font-semibold"
            >
              Shop All Products
            </Link>
            <Link
              href="/products?category=laundry-care"
              onClick={() => setMobileOpen(false)}
              className="py-0.5 text-sm text-[#5C6460]"
            >
              Laundry &amp; Cloth Liquids
            </Link>
            <Link
              href="/products?category=dish-kitchen-care"
              onClick={() => setMobileOpen(false)}
              className="py-0.5 text-sm text-[#5C6460]"
            >
              Dish &amp; Kitchen Care
            </Link>
            <Link
              href="/products?category=surface-sanitization"
              onClick={() => setMobileOpen(false)}
              className="py-0.5 text-sm text-[#5C6460]"
            >
              Floor &amp; Surface Cleaners
            </Link>
            <Link
              href="/b2b"
              onClick={() => setMobileOpen(false)}
              className="py-1 text-sm font-semibold text-[#2B4C3F]"
            >
              B2B Wholesale
            </Link>
            <Link
              href="/cart"
              onClick={() => setMobileOpen(false)}
              className="py-1 text-sm font-semibold text-[#1A1A1A]"
            >
              Supply Bag &amp; Checkout ({summary?.itemCount ?? 0})
            </Link>
            {isAdmin && (
              <Link
                href="/admin"
                onClick={() => setMobileOpen(false)}
                className="py-1 text-sm font-bold text-[#2B4C3F]"
              >
                Admin Console
              </Link>
            )}
            <div className="pt-2 border-t border-[#E2E0D8] flex flex-wrap gap-2">
              {session ? (
                <>
                  <Link
                    href="/account"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1"
                  >
                    <Button variant="outline" size="sm" className="w-full">
                      Account &amp; Orders
                    </Button>
                  </Link>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => signOut({ callbackUrl: "/" })}
                  >
                    Sign out
                  </Button>
                </>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="w-full"
                >
                  <Button size="sm" className="w-full">
                    Sign in / Register
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
