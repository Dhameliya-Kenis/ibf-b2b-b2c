"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2 } from "lucide-react";
import { formatPaise } from "@/lib/core/format";
import { Button } from "@/components/ui/button";

export interface HeroSlideItem {
  slug: string;
  title: string;
  shortLabel: string;
  packBadge: string;
  imageUrl: string;
  pricePaise: number;
  categoryName: string;
}

export function HeroShowcase({
  slides,
  isWholesaleActive,
}: {
  slides: HeroSlideItem[];
  isWholesaleActive: boolean;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || slides.length <= 1) return;
    const id = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % slides.length);
    }, 3500);
    return () => clearInterval(id);
  }, [paused, slides.length]);

  const active = slides[activeIdx] ?? slides[0];

  return (
    <section className="relative overflow-hidden bg-[#0D100F] text-[#FAF9F6]">
      {/* Subtle Architectural Grid & Ambient Spotlight Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(60% 70% at 78% 45%, rgba(43, 76, 63, 0.42), transparent 70%), radial-gradient(40% 50% at 20% 15%, rgba(217, 56, 85, 0.16), transparent 65%), linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)",
          backgroundSize: "100% 100%, 100% 100%, 48px 48px, 48px 48px",
        }}
      />

      <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 py-9 sm:px-6 sm:py-12 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-16">
        {/* Left: Futuristic Editorial Typography & Telemetry */}
        <div
          className={`${
            active ? "lg:col-span-6" : "lg:col-span-10 max-w-2xl"
          } space-y-5 sm:space-y-6`}
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-3 py-1 text-[10px] sm:text-[11px] font-semibold tracking-wider text-[#FAF9F6]/90 backdrop-blur-md">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#4ADE80] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#22C55E]" />
            </span>
            <span>IBF® SEALED LIQUID FORMULATIONS</span>
          </div>

          <div>
            <h1 className="text-3xl font-extrabold leading-[1.06] tracking-tight sm:text-5xl lg:text-[3.35rem]">
              Ilentine Beltin Filtec{" "}
              <span className="bg-gradient-to-r from-[#FAF9F6] via-[#F2B8C2] to-[#D93855] bg-clip-text text-transparent">
                (IBF)
              </span>
            </h1>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#FAF9F6]/75 sm:text-base">
              High-active cloth washing, dishwashing, and surface cleaning
              liquids engineered for households and commercial facilities in 1L,
              5L, 10L &amp; 20L sealed packs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link href="/products">
              <Button
                size="lg"
                className="group bg-[#FAF9F6] text-[#0D100F] font-bold hover:bg-white shadow-[0_0_24px_rgba(250,249,246,0.2)]"
              >
                Shop Products
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Button>
            </Link>
            <Link href="/b2b">
              <Button
                size="lg"
                variant="outline"
                className="border-white/20 bg-white/[0.06] text-[#FAF9F6] backdrop-blur-md hover:border-[#2B4C3F] hover:bg-[#2B4C3F]/80"
              >
                <Building2 className="h-4 w-4" />
                B2B Wholesale
              </Button>
            </Link>
          </div>

          <div className="grid max-w-md grid-cols-3 divide-x divide-white/10 border-t border-white/10 pt-4 sm:pt-5">
            <div className="pr-2 sm:pr-4">
              <div className="font-mono text-xs font-bold text-white sm:text-base">
                1L – 20L
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#FAF9F6]/55">
                Sealed Packs
              </div>
            </div>
            <div className="px-2 sm:px-4">
              <div className="font-mono text-xs font-bold text-white sm:text-base">
                B2C + B2B
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#FAF9F6]/55">
                Tiered Pricing
              </div>
            </div>
            <div className="pl-2 sm:pl-4">
              <div className="font-mono text-xs font-bold text-white sm:text-base">
                GST Ready
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#FAF9F6]/55">
                CGST / IGST
              </div>
            </div>
          </div>
        </div>

        {/* Right: Enlarged Borderless Spotlight Pedestal + Pack Rail */}
        {active && (
          <div
            className="lg:col-span-6"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            <div className="grid grid-cols-12 gap-3 sm:gap-3.5">
              <Link
                href={`/products/${active.slug}`}
                className="group relative col-span-12 flex h-[280px] sm:col-span-9 sm:h-[400px] items-center justify-center overflow-hidden rounded-lg bg-[#FAF9F6] p-4 sm:p-5 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.85)]"
              >
                <span className="absolute left-3 top-3 sm:left-3.5 sm:top-3.5 z-20 rounded-sm bg-[#0D100F]/85 px-2.5 py-1 font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-white backdrop-blur-sm">
                  {active.packBadge}
                </span>

                {/* Subtle floor shadow under floating bottle */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-14 h-4 w-44 rounded-full bg-black/15 blur-md transition-transform duration-500 group-hover:scale-110"
                />

                <img
                  key={active.imageUrl}
                  src={active.imageUrl}
                  alt={active.title}
                  className="relative z-10 max-h-[205px] sm:max-h-[315px] w-auto object-contain mix-blend-multiply transition-transform duration-500 group-hover:scale-105"
                />

                <div className="absolute inset-x-3 bottom-3 sm:inset-x-3.5 sm:bottom-3.5 z-20 flex items-center justify-between gap-2 rounded-md border border-black/10 bg-[#0D100F]/90 px-3 py-2 sm:px-3.5 sm:py-2.5 text-white backdrop-blur-md">
                  <span className="truncate text-xs sm:text-sm font-bold">
                    {active.shortLabel}
                  </span>
                  <span className="shrink-0 font-mono text-xs sm:text-sm font-bold text-[#F2B8C2] tabular-nums">
                    {isWholesaleActive ? "B2B " : "From "}
                    {formatPaise(active.pricePaise)}
                  </span>
                </div>
              </Link>

              {/* Horizontal 4-tile grid on mobile; Vertical Pack Selector Rail on sm+ */}
              <div className="col-span-12 grid grid-cols-4 gap-2 sm:col-span-3 sm:flex sm:flex-col sm:justify-between sm:gap-2.5">
                {slides.map((slide, idx) => {
                  const selected = idx === activeIdx;
                  return (
                    <button
                      key={slide.slug + idx}
                      type="button"
                      onClick={() => setActiveIdx(idx)}
                      onMouseEnter={() => setActiveIdx(idx)}
                      className={`group relative flex flex-col sm:flex-row sm:flex-1 items-center gap-1.5 sm:gap-2.5 overflow-hidden rounded-lg border p-1.5 sm:p-2 text-center sm:text-left transition cursor-pointer ${
                        selected
                          ? "border-[#D93855]/85 bg-white/15 shadow-[0_0_24px_rgba(217,56,85,0.25)]"
                          : "border-white/10 bg-white/[0.04] opacity-75 hover:opacity-100 hover:border-white/25"
                      }`}
                    >
                      <div className="h-12 w-full sm:h-full sm:w-11 shrink-0 rounded-sm bg-[#FAF9F6] p-0.5 flex items-center justify-center">
                        <img
                          src={slide.imageUrl}
                          alt={slide.shortLabel}
                          className="max-h-full w-auto object-contain mix-blend-multiply"
                        />
                      </div>
                      <div className="min-w-0 w-full sm:flex-1">
                        <div className="truncate font-mono text-[9px] sm:text-[11px] font-bold text-[#FAF9F6]">
                          {slide.packBadge}
                        </div>
                        <div className="hidden sm:block truncate text-[11px] text-[#FAF9F6]/70">
                          {slide.shortLabel}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
