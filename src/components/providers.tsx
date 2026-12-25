"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import type { Session } from "next-auth";
import { SessionProvider, useSession } from "next-auth/react";
import { RefreshCw } from "lucide-react";
import type { CartSummary } from "@/lib/core/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export interface OptimisticCartItemMeta {
  productId: string;
  productSlug: string;
  productTitle: string;
  variantLabel: string;
  sku: string;
  imageUrl?: string | null;
  unitPricePaise: number;
  availableStock: number;
}

export interface StoreSettingsSummary {
  legalName: string;
  address: string;
  stateCode: string;
  razorpayEnabled: boolean;
  pickupWindowDays: number;
}

interface CartContextValue {
  summary: CartSummary | null;
  storeSettings: StoreSettingsSummary | null;
  loading: boolean;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  authToast: { id: number; callbackUrl: string } | null;
  dismissAuthToast: () => void;
  refreshCart: (stateCode?: string) => Promise<void>;
  addToCart: (
    variantId: string,
    quantity: number,
    meta?: OptimisticCartItemMeta
  ) => Promise<{ ok: boolean; error?: string; requiresAuth?: boolean }>;
  setItemQuantity: (
    variantId: string,
    quantity: number
  ) => Promise<{ ok: boolean; error?: string }>;
  clearCart: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

export interface SellerInfo {
  legalName: string;
  gstin: string;
}

const SellerInfoContext = createContext<SellerInfo>({
  legalName: "Ilentine Beltin Filtec",
  gstin: "",
});

export function useSellerInfo() {
  return useContext(SellerInfoContext);
}

function CartProviderInner({ children }: { children: React.ReactNode }) {
  const { status } = useSession();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  const [summary, setSummary] = useState<CartSummary | null>(null);
  const [storeSettings, setStoreSettings] =
    useState<StoreSettingsSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [refreshPromptOpen, setRefreshPromptOpen] = useState(false);
  const baselineSettingsVersionRef = useRef<string | null>(null);
  const [authToast, setAuthToast] = useState<{
    id: number;
    callbackUrl: string;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const summaryRef = useRef<CartSummary | null>(null);
  summaryRef.current = summary;

  useEffect(() => {
    if (status !== "authenticated") {
      baselineSettingsVersionRef.current = null;
      setRefreshPromptOpen(false);
      return;
    }

    const es = new EventSource("/api/v1/events/store-config");

    const handleVersion = (raw: string, isInitial: boolean) => {
      try {
        const parsed = JSON.parse(raw) as { version?: string };
        const nextVer = parsed.version;
        if (!nextVer) return;

        if (isInitial && baselineSettingsVersionRef.current === null) {
          baselineSettingsVersionRef.current = nextVer;
          return;
        }

        if (
          baselineSettingsVersionRef.current &&
          baselineSettingsVersionRef.current !== nextVer
        ) {
          if (pathnameRef.current === "/admin/settings") {
            baselineSettingsVersionRef.current = nextVer;
          } else {
            setRefreshPromptOpen(true);
          }
        }
      } catch {
        // Ignore malformed event payloads
      }
    };

    es.addEventListener("init", (ev) =>
      handleVersion((ev as MessageEvent<string>).data, true)
    );
    es.addEventListener("updated", (ev) =>
      handleVersion((ev as MessageEvent<string>).data, false)
    );

    return () => {
      es.close();
    };
  }, [status]);

  const dismissAuthToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setAuthToast(null);
  }, []);

  const showLoginRequiredToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    const callbackUrl =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}`
        : "/";
    setAuthToast({ id: Date.now(), callbackUrl });
    toastTimerRef.current = setTimeout(() => {
      setAuthToast(null);
      toastTimerRef.current = null;
    }, 6500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (status === "authenticated") {
      dismissAuthToast();
    }
  }, [status, dismissAuthToast]);

  const refreshCart = useCallback(async (stateCode?: string) => {
    try {
      const qs = stateCode ? `?stateCode=${encodeURIComponent(stateCode)}` : "";
      const res = await fetch(`/api/v1/cart${qs}`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          summary: CartSummary;
          storeSettings?: StoreSettingsSummary;
        };
        setSummary(data.summary);
        if (data.storeSettings) setStoreSettings(data.storeSettings);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    if (status !== "loading") {
      void refreshCart();
    }
  }, [status, refreshCart]);

  const addToCart = useCallback(
    async (
      variantId: string,
      quantity: number,
      meta?: OptimisticCartItemMeta
    ) => {
      if (status !== "authenticated") {
        showLoginRequiredToast();
        return {
          ok: false,
          requiresAuth: true,
          error: "Please log in or sign up first to proceed with checkout.",
        };
      }

      const prev = summaryRef.current;

      // Instant optimistic update + open bag immediately (0ms perceived latency)
      setDrawerOpen(true);
      if (meta) {
        setSummary((cur) => {
          const base: CartSummary = cur ?? {
            pricingMode: "B2C_RETAIL",
            sellerStateCode: "27",
            buyerStateCode: "27",
            taxType: "INTRA_STATE",
            lines: [],
            itemCount: 0,
            subtotalPaise: 0,
            retailSubtotalPaise: 0,
            totalSavingsPaise: 0,
            cgstTotalPaise: 0,
            sgstTotalPaise: 0,
            igstTotalPaise: 0,
            totalTaxPaise: 0,
            grandTotalPaise: 0,
            canCheckout: true,
            blockingReasons: [],
          };

          const existingIdx = base.lines.findIndex(
            (l) => l.variantId === variantId
          );
          const nextLines = [...base.lines];
          if (existingIdx >= 0) {
            const line = nextLines[existingIdx]!;
            const nextQty = line.quantity + quantity;
            nextLines[existingIdx] = {
              ...line,
              quantity: nextQty,
              lineSubtotalPaise: line.effectiveUnitPricePaise * nextQty,
            };
          } else {
            nextLines.push({
              productId: meta.productId,
              productSlug: meta.productSlug,
              productTitle: meta.productTitle,
              variantId,
              variantLabel: meta.variantLabel,
              sku: meta.sku,
              imageUrl: meta.imageUrl ?? null,
              quantity,
              availableStock: meta.availableStock,
              retailUnitPricePaise: meta.unitPricePaise,
              effectiveUnitPricePaise: meta.unitPricePaise,
              appliedTierLabel: "Calculating...",
              isWholesalePrice: false,
              effectiveMoq: 1,
              moqMet: true,
              moqShortfall: 0,
              effectiveRetailMaxQty: Math.max(4, quantity),
              retailLimitMet: true,
              stockMet: true,
              lineSubtotalPaise: meta.unitPricePaise * quantity,
              lineSavingsPaise: 0,
              gst: {
                taxType: base.taxType,
                gstRatePercent: 18,
                cgstRatePercent: 9,
                sgstRatePercent: 9,
                igstRatePercent: 0,
                taxableAmountPaise: meta.unitPricePaise * quantity,
                cgstPaise: 0,
                sgstPaise: 0,
                igstPaise: 0,
                totalTaxPaise: 0,
                grandTotalPaise: meta.unitPricePaise * quantity,
              },
            });
          }

          const subtotal = nextLines.reduce(
            (acc, l) => acc + l.lineSubtotalPaise,
            0
          );
          return {
            ...base,
            lines: nextLines,
            itemCount: nextLines.reduce((acc, l) => acc + l.quantity, 0),
            subtotalPaise: subtotal,
            grandTotalPaise: subtotal + base.totalTaxPaise,
          };
        });
      }

      setLoading(true);
      try {
        const res = await fetch("/api/v1/cart/items", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ variantId, quantity }),
        });
        const data = (await res.json()) as {
          summary?: CartSummary;
          error?: string;
        };
        if (!res.ok) {
          setSummary(prev);
          return { ok: false, error: data.error || "Failed to add item" };
        }
        if (data.summary) setSummary(data.summary);
        return { ok: true };
      } catch {
        setSummary(prev);
        return { ok: false, error: "Network error adding item to bag" };
      } finally {
        setLoading(false);
      }
    },
    [status, showLoginRequiredToast]
  );

  const setItemQuantity = useCallback(
    async (variantId: string, quantity: number) => {
      const prev = summaryRef.current;

      // Instant optimistic update on +/-/remove
      if (prev) {
        const nextLines =
          quantity <= 0
            ? prev.lines.filter((l) => l.variantId !== variantId)
            : prev.lines.map((l) =>
                l.variantId === variantId
                  ? {
                      ...l,
                      quantity,
                      lineSubtotalPaise: l.effectiveUnitPricePaise * quantity,
                    }
                  : l
              );
        const nextSub = nextLines.reduce(
          (acc, l) => acc + l.lineSubtotalPaise,
          0
        );
        setSummary({
          ...prev,
          lines: nextLines,
          itemCount: nextLines.reduce((acc, l) => acc + l.quantity, 0),
          subtotalPaise: nextSub,
        });
      }

      setLoading(true);
      try {
        const res = await fetch("/api/v1/cart/items", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ variantId, quantity }),
        });
        const data = (await res.json()) as {
          summary?: CartSummary;
          error?: string;
        };
        if (!res.ok) {
          setSummary(prev);
          return { ok: false, error: data.error || "Failed to update cart" };
        }
        if (data.summary) setSummary(data.summary);
        return { ok: true };
      } catch {
        setSummary(prev);
        return { ok: false, error: "Network error updating cart" };
      } finally {
        setLoading(false);
      }
    },
    [status, showLoginRequiredToast]
  );

  const clearCart = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/cart", { method: "DELETE" });
      if (res.ok) {
        const data = (await res.json()) as {
          summary: CartSummary;
          storeSettings?: StoreSettingsSummary;
        };
        setSummary(data.summary);
        if (data.storeSettings) setStoreSettings(data.storeSettings);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  return (
    <CartContext.Provider
      value={{
        summary,
        storeSettings,
        loading,
        drawerOpen,
        setDrawerOpen,
        authToast,
        dismissAuthToast,
        refreshCart,
        addToCart,
        setItemQuantity,
        clearCart,
      }}
    >
      {children}

      <Dialog open={refreshPromptOpen}>
        <DialogContent
          hideCloseButton
          className="max-w-md"
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-[#2B4C3F]/10 text-[#2B4C3F]">
              <RefreshCw className="h-4 w-4" />
            </div>
            <div className="space-y-1.5">
              <DialogTitle>Store Settings Updated</DialogTitle>
              <p className="text-sm leading-relaxed text-[#5C6460]">
                Store settings were updated by an administrator. Please click OK
                to refresh the site.
              </p>
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <Button
              type="button"
              variant="forest"
              onClick={() => window.location.reload()}
              className="min-w-[96px]"
            >
              OK
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </CartContext.Provider>
  );
}

export function Providers({
  children,
  session,
  sellerInfo,
}: {
  children: React.ReactNode;
  session?: Session | null;
  sellerInfo?: SellerInfo;
}) {
  return (
    <SessionProvider session={session} refetchOnWindowFocus={false}>
      <SellerInfoContext.Provider
        value={sellerInfo ?? { legalName: "Ilentine Beltin Filtec", gstin: "" }}
      >
        <CartProviderInner>{children}</CartProviderInner>
      </SellerInfoContext.Provider>
    </SessionProvider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within Providers");
  }
  return ctx;
}
