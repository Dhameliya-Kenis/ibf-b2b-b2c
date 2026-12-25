"use client";

import React from "react";
import Link from "next/link";
import { useSellerInfo } from "@/components/providers";

export function Footer() {
  const seller = useSellerInfo();
  const legalName = seller.legalName || "Ilentine Beltin Filtec";

  return (
    <footer className="border-t border-[#E2E0D8] bg-[#1A1A1A] text-[#FAF9F6]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/ibf-logo.png"
                alt="IBF Logo"
                className="h-10 w-auto rounded-sm object-contain sm:h-11"
              />
              <span className="inline-flex flex-col leading-none">
                <span
                  className="text-lg font-extrabold tracking-tight text-[#FAF9F6] sm:text-xl"
                  style={{
                    fontFamily:
                      "'Plus Jakarta Sans', var(--font-sans), sans-serif",
                  }}
                >
                  {legalName}
                </span>
                <span className="mt-1.5 h-[2px] w-full rounded-full bg-[#D93855]" />
              </span>
            </div>
            {seller.gstin ? (
              <p className="mt-3 font-mono text-xs text-[#FAF9F6]/70">
                GSTIN: {seller.gstin}
              </p>
            ) : null}
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-widest text-[#FAF9F6]/50">
              Shop
            </h4>
            <ul className="mt-3 space-y-2 text-sm text-[#FAF9F6]/85">
              <li>
                <Link href="/products" className="hover:text-white">
                  All Products
                </Link>
              </li>
              <li>
                <Link
                  href="/products?category=laundry-care"
                  className="hover:text-white"
                >
                  Cloth Washing Liquids
                </Link>
              </li>
              <li>
                <Link
                  href="/products?category=dish-kitchen-care"
                  className="hover:text-white"
                >
                  Dishwashing Liquids
                </Link>
              </li>
              <li>
                <Link href="/b2b" className="hover:text-white">
                  B2B Wholesale
                </Link>
              </li>
              <li>
                <Link href="/account" className="hover:text-white">
                  My Orders &amp; Invoices
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-widest text-[#FAF9F6]/50">
              Policies
            </h4>
            <ul className="mt-3 space-y-2 text-sm text-[#FAF9F6]/85">
              <li>
                <Link href="/policies/terms" className="hover:text-white">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link href="/policies/privacy" className="hover:text-white">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/policies/shipping" className="hover:text-white">
                  Shipping Policy
                </Link>
              </li>
              <li>
                <Link href="/policies/returns" className="hover:text-white">
                  Returns &amp; Claims
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-white/10 pt-6 text-xs text-[#FAF9F6]/50">
          © {new Date().getFullYear()} Ilentine Beltin Filtec (IBF). All rights
          reserved.
        </div>
      </div>
    </footer>
  );
}
