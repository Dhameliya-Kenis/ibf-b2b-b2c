"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Download,
  Edit3,
  Plus,
  Search,
  Upload,
} from "lucide-react";
import { rupeesToPaise } from "@/lib/core/format";
import { AdminShell } from "@/components/admin/AdminShell";
import {
  GuidedProductDrawer,
  type AdminCategory,
  type AdminProductRecord,
} from "@/components/admin/GuidedProductDrawer";
import { CsvImportModal } from "@/components/admin/CsvImportModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { inputErrorClass } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";

interface QuickDraft {
  b2cInr: number;
  b2bInr: number;
  retailMaxQty: number;
  moq: number;
  primaryStock: number;
  status: "ACTIVE" | "DRAFT" | "ARCHIVED";
  dirty: boolean;
}

export default function AdminCatalogPage() {
  const [products, setProducts] = useState<AdminProductRecord[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [globalGstRate, setGlobalGstRate] = useState<number>(18);
  const [stats, setStats] = useState({
    totalProducts: 0,
    heroCount: 0,
    pendingB2BCount: 0,
    openQuotesCount: 0,
    ordersCount: 0,
  });

  const [qInput, setQInput] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const [quickDrafts, setQuickDrafts] = useState<Record<string, QuickDraft>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [savingRowId, setSavingRowId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] =
    useState<AdminProductRecord | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setQDebounced(qInput), 250);
    return () => clearTimeout(t);
  }, [qInput]);

  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    setBannerError(null);
    try {
      const params = new URLSearchParams();
      if (qDebounced) params.set("q", qDebounced);
      if (categoryId) params.set("categoryId", categoryId);
      if (statusFilter) params.set("status", statusFilter);

      const res = await fetch(`/api/v1/admin/products?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        setBannerError("Failed to load catalog");
        return;
      }
      const data = (await res.json()) as {
        defaultGstRate?: number;
        categories: AdminCategory[];
        products: AdminProductRecord[];
        stats: typeof stats;
      };
      if (typeof data.defaultGstRate === "number") {
        setGlobalGstRate(data.defaultGstRate);
      }
      setCategories(data.categories);
      setProducts(data.products);
      setStats(data.stats);

      const nextDrafts: Record<string, QuickDraft> = {};
      for (const p of data.products) {
        nextDrafts[p.id] = {
          b2cInr: p.b2cPricePaise / 100,
          b2bInr: p.b2bBasePricePaise / 100,
          retailMaxQty: p.retailMaxQty ?? 4,
          moq: p.moq,
          primaryStock: p.variants[0]?.stock ?? 0,
          status: p.status,
          dirty: false,
        };
      }
      setQuickDrafts(nextDrafts);
      setRowErrors({});
      setSelectedIds([]);
    } finally {
      setLoading(false);
    }
  }, [qDebounced, categoryId, statusFilter]);

  useEffect(() => {
    void fetchCatalog();
  }, [fetchCatalog]);

  function updateDraft(id: string, patch: Partial<QuickDraft>) {
    setRowErrors((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    setQuickDrafts((prev) => {
      const cur = prev[id];
      if (!cur) return prev;
      return {
        ...prev,
        [id]: { ...cur, ...patch, dirty: true },
      };
    });
  }

  async function saveQuickEdit(product: AdminProductRecord) {
    const draft = quickDrafts[product.id];
    if (!draft) return;

    if (!Number.isFinite(draft.b2cInr) || draft.b2cInr < 1) {
      setRowErrors((prev) => ({
        ...prev,
        [product.id]: "B2C price must be at least ₹1.",
      }));
      return;
    }
    if (!Number.isFinite(draft.b2bInr) || draft.b2bInr < 1) {
      setRowErrors((prev) => ({
        ...prev,
        [product.id]: "B2B base price must be at least ₹1.",
      }));
      return;
    }
    if (draft.b2bInr > draft.b2cInr) {
      setRowErrors((prev) => ({
        ...prev,
        [product.id]: "B2B base price cannot exceed B2C price.",
      }));
      return;
    }
    if (!Number.isInteger(draft.retailMaxQty) || draft.retailMaxQty < 1) {
      setRowErrors((prev) => ({
        ...prev,
        [product.id]: "Retail max quantity must be a whole number ≥ 1.",
      }));
      return;
    }
    if (!Number.isInteger(draft.moq) || draft.moq < 1) {
      setRowErrors((prev) => ({
        ...prev,
        [product.id]: "Wholesale MOQ must be a whole number ≥ 1.",
      }));
      return;
    }
    if (!Number.isInteger(draft.primaryStock) || draft.primaryStock < 0) {
      setRowErrors((prev) => ({
        ...prev,
        [product.id]: "Stock must be a whole number ≥ 0.",
      }));
      return;
    }

    setSavingRowId(product.id);
    try {
      const primaryVariant = product.variants[0];
      const res = await fetch(
        `/api/v1/admin/products/${product.id}/quick-edit`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            b2cPricePaise: rupeesToPaise(draft.b2cInr),
            b2bBasePricePaise: rupeesToPaise(draft.b2bInr),
            retailMaxQty: Number(draft.retailMaxQty),
            moq: Number(draft.moq),
            status: draft.status,
            ...(primaryVariant?.id
              ? {
                  variantStockUpdates: [
                    {
                      variantId: primaryVariant.id,
                      stock: Number(draft.primaryStock),
                    },
                  ],
                }
              : {}),
          }),
        }
      );
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setRowErrors((prev) => ({
          ...prev,
          [product.id]: err.error || "Quick-edit failed",
        }));
      } else {
        await fetchCatalog();
      }
    } finally {
      setSavingRowId(null);
    }
  }

  async function toggleHeroImmediate(
    product: AdminProductRecord,
    nextShowInHero: boolean
  ) {
    setRowErrors((prev) => {
      const copy = { ...prev };
      delete copy[product.id];
      return copy;
    });
    setSavingRowId(product.id);
    try {
      const res = await fetch(
        `/api/v1/admin/products/${product.id}/quick-edit`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ showInHero: nextShowInHero }),
        }
      );
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setRowErrors((prev) => ({
          ...prev,
          [product.id]:
            err.error || "Failed to update main dashboard hero selection",
        }));
      } else {
        await fetchCatalog();
      }
    } finally {
      setSavingRowId(null);
    }
  }

  async function toggleStatusImmediate(
    product: AdminProductRecord,
    nextStatus: "ACTIVE" | "DRAFT"
  ) {
    setSavingRowId(product.id);
    try {
      const res = await fetch(
        `/api/v1/admin/products/${product.id}/quick-edit`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      if (!res.ok) {
        setBannerError("Failed to toggle product status");
      } else {
        await fetchCatalog();
      }
    } finally {
      setSavingRowId(null);
    }
  }

  async function duplicateProduct(productId: string) {
    const res = await fetch(`/api/v1/admin/products/${productId}/duplicate`, {
      method: "POST",
    });
    if (!res.ok) {
      setBannerError("Failed to duplicate product");
    } else {
      await fetchCatalog();
    }
  }

  async function runBulkAction(action: "PUBLISH" | "ARCHIVE" | "DRAFT") {
    if (selectedIds.length === 0) return;
    const res = await fetch("/api/v1/admin/products/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productIds: selectedIds, action }),
    });
    if (!res.ok) {
      setBannerError("Bulk action failed");
    } else {
      await fetchCatalog();
    }
  }

  return (
    <AdminShell
      title="IBF Catalog & Quick-Edit Studio"
      subtitle="Manage Ilentine Beltin Filtec liquid products, 5L/10L/20L pack variants, stock, and B2B tiers."
      actions={
        <>
          <a href="/api/v1/admin/products/csv">
            <Button variant="outline" className="gap-1.5">
              <Upload className="h-4 w-4" />
              Export Products
            </Button>
          </a>
          <Button
            variant="outline"
            onClick={() => setCsvOpen(true)}
            className="gap-1.5"
          >
            <Download className="h-4 w-4" />
            Import Products
          </Button>
          <Button
            onClick={() => {
              setEditingProduct(null);
              setDrawerOpen(true);
            }}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </Button>
        </>
      }
    >
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-sm border border-[#E2E0D8] bg-white p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#5C6460]">
            Catalog Products
          </p>
          <p className="mt-1 font-mono text-2xl font-extrabold">
            {stats.totalProducts}
          </p>
        </div>
        <Link
          href="/admin/orders"
          className="rounded-sm border border-[#E2E0D8] bg-white p-4 hover:border-[#1A1A1A]"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#5C6460]">
            Total Orders
          </p>
          <p className="mt-1 font-mono text-2xl font-extrabold">
            {stats.ordersCount}
          </p>
        </Link>
        <Link
          href="/admin/b2b"
          className="rounded-sm border border-[#E2E0D8] bg-white p-4 hover:border-[#1A1A1A]"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#C85A32]">
            Pending B2B Approvals
          </p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-[#C85A32]">
            {stats.pendingB2BCount}
          </p>
        </Link>
        <Link
          href="/admin/quotes"
          className="rounded-sm border border-[#E2E0D8] bg-white p-4 hover:border-[#1A1A1A]"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#2B4C3F]">
            Open Bulk Quotes
          </p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-[#2B4C3F]">
            {stats.openQuotesCount}
          </p>
        </Link>
      </div>

      {bannerError && (
        <div className="mb-4 rounded-sm border border-[#C85A32]/30 bg-[#C85A32]/10 px-4 py-2.5 text-xs font-semibold text-[#C85A32]">
          {bannerError}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#E2E0D8] bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C6460]" />
            <Input
              value={qInput}
              onChange={(e) => setQInput(e.target.value)}
              placeholder="Search title, slug, or SKU..."
              className="h-9 pl-9 text-xs"
            />
          </div>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="h-9 rounded-sm border border-[#E2E0D8] bg-white px-2.5 text-xs"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-sm border border-[#E2E0D8] bg-white px-2.5 text-xs"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="DRAFT">DRAFT</option>
            <option value="ARCHIVED">ARCHIVED</option>
          </select>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#5C6460]">
              {selectedIds.length} selected:
            </span>
            <Button
              size="sm"
              variant="forest"
              onClick={() => void runBulkAction("PUBLISH")}
            >
              Publish
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void runBulkAction("DRAFT")}
            >
              Set Draft
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void runBulkAction("ARCHIVE")}
            >
              Archive
            </Button>
          </div>
        )}
      </div>

      <div className="overflow-x-auto rounded-sm border border-[#E2E0D8] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E2E0D8] bg-[#F3F1EA] text-[10px] uppercase tracking-wider text-[#5C6460]">
            <tr>
              <th className="p-3 w-8">
                <input
                  type="checkbox"
                  checked={
                    products.length > 0 &&
                    selectedIds.length === products.length
                  }
                  onChange={(e) =>
                    setSelectedIds(
                      e.target.checked ? products.map((p) => p.id) : []
                    )
                  }
                />
              </th>
              <th className="p-3">Product</th>
              <th className="p-3">Packs &amp; SKUs</th>
              <th className="p-3">Lead Stock</th>
              <th className="p-3">Retail (₹)</th>
              <th className="p-3">Retail Max</th>
              <th className="p-3">B2B (₹)</th>
              <th className="p-3">B2B MOQ</th>
              <th className="p-3 text-center">Hero ({stats.heroCount}/4)</th>
              <th className="p-3">Live Toggle</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E0D8]">
            {loading ? (
              <tr>
                <td colSpan={11} className="p-8 text-center text-[#5C6460]">
                  Loading catalog...
                </td>
              </tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan={11} className="p-8 text-center text-[#5C6460]">
                  No products found. Click &ldquo;Add Product&rdquo; to create
                  one.
                </td>
              </tr>
            ) : (
              products.map((p) => {
                const draft = quickDrafts[p.id] ?? {
                  b2cInr: p.b2cPricePaise / 100,
                  b2bInr: p.b2bBasePricePaise / 100,
                  retailMaxQty: p.retailMaxQty ?? 4,
                  moq: p.moq,
                  primaryStock: p.variants[0]?.stock ?? 0,
                  status: p.status,
                  dirty: false,
                };
                const totalStock = p.variants.reduce(
                  (acc, v) => acc + v.stock,
                  0
                );
                const leadSku = p.variants[0]?.sku || "—";
                const rowError = rowErrors[p.id];

                return (
                  <React.Fragment key={p.id}>
                    <tr className="hover:bg-[#FAF9F6]">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(p.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, p.id]
                                : prev.filter((id) => id !== p.id)
                            )
                          }
                        />
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={
                              p.images[0]?.url ||
                              "/images/products/real/pink-5l-1.jpg"
                            }
                            alt={p.title}
                            className="h-12 w-10 shrink-0 rounded-sm border border-[#E2E0D8] bg-white object-contain p-0.5"
                          />
                          <div>
                            <div className="font-bold text-[#1A1A1A] text-sm">
                              {p.title}
                            </div>
                            <div className="text-[11px] text-[#5C6460]">
                              {p.category.name} • Retail ≤{p.retailMaxQty ?? 4} •
                              B2B MOQ {p.moq} • GST {p.gstRatePercent}%
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-mono font-semibold text-[#1A1A1A]">
                          {leadSku}
                        </div>
                        <div className="text-[11px] text-[#5C6460]">
                          {p.variants.length} pack(s) • Total {totalStock}
                        </div>
                      </td>
                      <td className="p-3">
                        <Input
                          type="number"
                          min={0}
                          value={draft.primaryStock}
                          onChange={(e) =>
                            updateDraft(p.id, {
                              primaryStock: parseInt(e.target.value, 10) || 0,
                            })
                          }
                          className={`h-8 w-20 font-mono text-xs ${inputErrorClass(
                            Boolean(rowError)
                          )}`}
                        />
                      </td>
                      <td className="p-3">
                        <Input
                          type="number"
                          min={1}
                          value={draft.b2cInr}
                          onChange={(e) =>
                            updateDraft(p.id, {
                              b2cInr: Number(e.target.value),
                            })
                          }
                          className={`h-8 w-20 font-mono text-xs ${inputErrorClass(
                            Boolean(rowError)
                          )}`}
                        />
                      </td>
                      <td className="p-3">
                        <Input
                          type="number"
                          min={1}
                          value={draft.retailMaxQty}
                          onChange={(e) =>
                            updateDraft(p.id, {
                              retailMaxQty: parseInt(e.target.value, 10) || 0,
                            })
                          }
                          className={`h-8 w-16 font-mono text-xs ${inputErrorClass(
                            Boolean(rowError)
                          )}`}
                        />
                      </td>
                      <td className="p-3">
                        <Input
                          type="number"
                          min={1}
                          value={draft.b2bInr}
                          onChange={(e) =>
                            updateDraft(p.id, {
                              b2bInr: Number(e.target.value),
                            })
                          }
                          className={`h-8 w-20 font-mono text-xs ${inputErrorClass(
                            Boolean(rowError)
                          )}`}
                        />
                      </td>
                      <td className="p-3">
                        <Input
                          type="number"
                          min={1}
                          value={draft.moq}
                          onChange={(e) =>
                            updateDraft(p.id, {
                              moq: parseInt(e.target.value, 10) || 0,
                            })
                          }
                          className={`h-8 w-16 font-mono text-xs ${inputErrorClass(
                            Boolean(rowError)
                          )}`}
                        />
                      </td>
                      <td className="p-3 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(p.showInHero)}
                          disabled={
                            savingRowId === p.id ||
                            (!p.showInHero && stats.heroCount >= 4)
                          }
                          title={
                            !p.showInHero && stats.heroCount >= 4
                              ? "Maximum 4 products already selected for Hero. Uncheck one first."
                              : "Show on Main Dashboard Hero"
                          }
                          onChange={(e) =>
                            void toggleHeroImmediate(p, e.target.checked)
                          }
                          className="h-4 w-4 accent-[#D93855] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        />
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          disabled={savingRowId === p.id}
                          onClick={() =>
                            void toggleStatusImmediate(
                              p,
                              p.status === "ACTIVE" ? "DRAFT" : "ACTIVE"
                            )
                          }
                          className="cursor-pointer"
                        >
                          <Badge
                            variant={
                              p.status === "ACTIVE"
                                ? "forest"
                                : p.status === "DRAFT"
                                  ? "terracotta"
                                  : "stone"
                            }
                          >
                            {p.status}
                          </Badge>
                        </button>
                      </td>
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {draft.dirty && (
                            <Button
                              size="sm"
                              variant="forest"
                              disabled={savingRowId === p.id}
                              onClick={() => void saveQuickEdit(p)}
                              className="h-8 px-2.5 gap-1"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Save
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            title="Duplicate product"
                            onClick={() => void duplicateProduct(p.id)}
                            className="h-8 px-2"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingProduct(p);
                              setDrawerOpen(true);
                            }}
                            className="h-8 px-2.5 gap-1"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                        </div>
                      </td>
                    </tr>
                    {rowError && (
                      <tr className="bg-[#C85A32]/10">
                        <td
                          colSpan={11}
                          className="px-4 py-1.5 text-xs font-semibold text-[#C85A32]"
                        >
                          {rowError}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <GuidedProductDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        categories={categories}
        globalGstRate={globalGstRate}
        initialProduct={editingProduct}
        onSaved={() => void fetchCatalog()}
      />

      <CsvImportModal
        open={csvOpen}
        onOpenChange={setCsvOpen}
        onImported={() => void fetchCatalog()}
      />
    </AdminShell>
  );
}
