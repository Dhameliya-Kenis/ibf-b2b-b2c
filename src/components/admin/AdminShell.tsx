"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  FileText,
  MessageSquareQuote,
  Package,
  ShoppingCart,
  SlidersHorizontal,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/admin", label: "Catalog", icon: Package },
  { href: "/admin/orders", label: "Orders & GST", icon: ShoppingCart },
  { href: "/admin/b2b", label: "B2B Approvals", icon: Building2 },
  { href: "/admin/quotes", label: "Bulk Quotes", icon: MessageSquareQuote },
  { href: "/admin/policies", label: "Policy Pages", icon: FileText },
  { href: "/admin/settings", label: "Settings", icon: SlidersHorizontal },
];

export function AdminShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1A1A1A]">
      <header className="sticky top-0 z-30 border-b border-[#E2E0D8] bg-white">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Link
              href="/admin"
              className="flex items-center gap-2.5 font-extrabold tracking-tight text-[#1A1A1A]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/ibf-logo.png"
                alt="IBF Logo"
                className="h-8 w-auto object-contain"
              />
              <span className="inline-flex flex-col leading-none">
                <span className="text-sm font-extrabold tracking-tight text-[#1A1A1A]">
                  Ilentine Beltin Filtec
                </span>
                <span className="mt-1 h-[2px] w-full rounded-full bg-[#D93855]" />
              </span>
              <span className="rounded-sm bg-[#F3F1EA] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#5C6460]">
                Admin
              </span>
            </Link>

            <nav className="hidden items-center gap-1 md:flex">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/admin"
                    ? pathname === "/admin"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-[#1A1A1A] text-[#FAF9F6]"
                        : "text-[#5C6460] hover:bg-[#F3F1EA] hover:text-[#1A1A1A]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C6460] hover:text-[#1A1A1A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            View Storefront
          </Link>
        </div>

        <div className="flex gap-2 overflow-x-auto border-t border-[#E2E0D8] px-4 py-2 md:hidden">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap rounded-sm px-2.5 py-1 text-xs font-semibold ${
                  active
                    ? "bg-[#1A1A1A] text-white"
                    : "bg-[#F3F1EA] text-[#5C6460]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col justify-between gap-4 border-b border-[#E2E0D8] pb-5 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-extrabold text-[#1A1A1A] sm:text-3xl">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1 text-sm text-[#5C6460]">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
        {children}
      </main>
    </div>
  );
}
