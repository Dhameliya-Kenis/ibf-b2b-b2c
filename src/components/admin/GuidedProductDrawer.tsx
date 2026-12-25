"use client";

import React, { useEffect, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  Grid,
  Leaf,
  Plus,
  Star,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { formatPaise, rupeesToPaise, slugify } from "@/lib/core/format";
import {
  extractZodFieldErrors,
  productUpsertSchema,
} from "@/lib/core/schemas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField, inputErrorClass } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
}

export interface AdminProductRecord {
  id: string;
  title: string;
  slug: string;
  subtitle: string | null;
  description: string;
  categoryId: string;
  status: "ACTIVE" | "DRAFT" | "ARCHIVED";
  showInHero?: boolean;
  b2cPricePaise: number;
  b2bBasePricePaise: number;
  gstRatePercent: number;
  retailMaxQty: number;
  moq: number;
  hsnCode: string | null;
  sustainabilityNote: string | null;
  materialsSpec: string | null;
  careSpec: string | null;
  originSpec: string | null;
  category: AdminCategory;
  images: Array<{
    id?: string;
    url: string;
    altText: string;
    isPrimary: boolean;
    sortOrder: number;
  }>;
  variants: Array<{
    id?: string;
    sku: string;
    size: string | null;
    color: string | null;
    packSize: string | null;
    stock: number;
    reservedStock?: number;
    b2cPriceOverridePaise?: number | null;
    b2bPriceOverridePaise?: number | null;
    retailMaxQtyOverride?: number | null;
    moqOverride?: number | null;
  }>;
  b2bTiers: Array<{
    id?: string;
    minQty: number;
    maxQty: number | null;
    unitPricePaise: number;
    discountPercent?: number | null;
    label: string | null;
  }>;
}

interface VariantDraft {
  id?: string;
  sku: string;
  size: string;
  color: string;
  packSize: string;
  stock: number;
  b2cPriceInr: string;
  b2bPriceInr: string;
  retailMaxQtyOverride: string;
  moqOverride: string;
}

interface TierDraft {
  minQty: number;
  maxQty: string;
  discountPercent: number;
  unitPriceInr: number;
  label: string;
}

interface ImageDraft {
  url: string;
  altText: string;
  isPrimary: boolean;
}

export function GuidedProductDrawer({
  open,
  onOpenChange,
  categories,
  globalGstRate = 18,
  initialProduct,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: AdminCategory[];
  globalGstRate?: number;
  initialProduct: AdminProductRecord | null;
  onSaved: () => void;
}) {
  const isEditing = Boolean(initialProduct);

  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEditedManually, setSlugEditedManually] = useState(false);
  const [subtitle, setSubtitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id || "");
  const [status, setStatus] = useState<"ACTIVE" | "DRAFT" | "ARCHIVED">("ACTIVE");
  const [showInHero, setShowInHero] = useState(false);
  const [b2cPriceInr, setB2cPriceInr] = useState(980);
  const [b2bBasePriceInr, setB2bBasePriceInr] = useState(760);
  const [gstRatePercent, setGstRatePercent] = useState(18);
  const [retailMaxQty, setRetailMaxQty] = useState(4);
  const [moq, setMoq] = useState(5);
  const [hsnCode, setHsnCode] = useState("34029011");
  const [sustainabilityNote, setSustainabilityNote] = useState("");
  const [materialsSpec, setMaterialsSpec] = useState("");
  const [careSpec, setCareSpec] = useState("");
  const [originSpec, setOriginSpec] = useState("");

  const [images, setImages] = useState<ImageDraft[]>([
    {
      url: "/images/products/real/pink-5l-1.jpg",
      altText: "IBF liquid pack profile",
      isPrimary: true,
    },
  ]);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);

  // Pack-size matrix builder
  const [matrixVolumes, setMatrixVolumes] = useState("5L, 10L, 20L");
  const [matrixFragrances, setMatrixFragrances] = useState("Fresh Alpine");
  const [matrixDefaultStock, setMatrixDefaultStock] = useState(60);
  const [variants, setVariants] = useState<VariantDraft[]>([
    {
      sku: "IBF-LIQ-5L",
      size: "5 Liter",
      color: "Fresh Alpine",
      packSize: "5 L Jerrycan",
      stock: 60,
      b2cPriceInr: "980",
      b2bPriceInr: "760",
      retailMaxQtyOverride: "4",
      moqOverride: "5",
    },
  ]);

  const [tiers, setTiers] = useState<TierDraft[]>([
    {
      minQty: 1,
      maxQty: "9",
      discountPercent: 0,
      unitPriceInr: 760,
      label: "1–9 packs",
    },
    {
      minQty: 10,
      maxQty: "49",
      discountPercent: 10,
      unitPriceInr: 684,
      label: "10–49 packs (-10%)",
    },
    {
      minQty: 50,
      maxQty: "",
      discountPercent: 18,
      unitPriceInr: 623,
      label: "50+ packs (-18%)",
    },
  ]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setError(null);
    setFieldErrors({});

    if (initialProduct) {
      setTitle(initialProduct.title);
      setSlug(initialProduct.slug);
      setSlugEditedManually(true);
      setSubtitle(initialProduct.subtitle || "");
      setDescription(initialProduct.description);
      setCategoryId(initialProduct.categoryId);
      setStatus(initialProduct.status);
      setShowInHero(Boolean(initialProduct.showInHero));
      setB2cPriceInr(initialProduct.b2cPricePaise / 100);
      setB2bBasePriceInr(initialProduct.b2bBasePricePaise / 100);
      setGstRatePercent(globalGstRate);
      setRetailMaxQty(initialProduct.retailMaxQty ?? 4);
      setMoq(initialProduct.moq);
      setHsnCode(initialProduct.hsnCode || "");
      setSustainabilityNote(initialProduct.sustainabilityNote || "");
      setMaterialsSpec(initialProduct.materialsSpec || "");
      setCareSpec(initialProduct.careSpec || "");
      setOriginSpec(initialProduct.originSpec || "");
      setImages(
        initialProduct.images.length > 0
          ? initialProduct.images.map((i) => ({
              url: i.url,
              altText: i.altText,
              isPrimary: i.isPrimary,
            }))
          : [
              {
                url: "/images/products/real/pink-5l-1.jpg",
                altText: initialProduct.title,
                isPrimary: true,
              },
            ]
      );
      setVariants(
        initialProduct.variants.map((v) => ({
          id: v.id,
          sku: v.sku,
          size: v.size || "",
          color: v.color || "",
          packSize: v.packSize || "",
          stock: v.stock,
          b2cPriceInr:
            v.b2cPriceOverridePaise != null
              ? String(v.b2cPriceOverridePaise / 100)
              : "",
          b2bPriceInr:
            v.b2bPriceOverridePaise != null
              ? String(v.b2bPriceOverridePaise / 100)
              : "",
          retailMaxQtyOverride:
            v.retailMaxQtyOverride != null
              ? String(v.retailMaxQtyOverride)
              : "",
          moqOverride: v.moqOverride != null ? String(v.moqOverride) : "",
        }))
      );
      setTiers(
        initialProduct.b2bTiers.map((t) => {
          const pct =
            t.discountPercent ??
            Math.max(
              0,
              Math.round(
                ((initialProduct.b2bBasePricePaise - t.unitPricePaise) /
                  initialProduct.b2bBasePricePaise) *
                  100
              )
            );
          return {
            minQty: t.minQty,
            maxQty: t.maxQty === null ? "" : String(t.maxQty),
            discountPercent: pct,
            unitPriceInr: t.unitPricePaise / 100,
            label: t.label || "",
          };
        })
      );
    } else {
      setTitle("");
      setSlug("");
      setSlugEditedManually(false);
      setSubtitle("");
      setDescription(
        "Concentrated liquid cleaning formulation engineered by Ilentine Beltin Filtec (IBF) for residential and commercial use."
      );
      setCategoryId(categories[0]?.id || "");
      setStatus("ACTIVE");
      setShowInHero(false);
      setB2cPriceInr(980);
      setB2bBasePriceInr(760);
      setGstRatePercent(globalGstRate);
      setRetailMaxQty(4);
      setMoq(5);
      setHsnCode("34029011");
      setSustainabilityNote(
        "Phosphate-free biodegradable surfactants, safe for greywater."
      );
      setMaterialsSpec("");
      setCareSpec("");
      setOriginSpec("Formulated & bottled by Ilentine Beltin Filtec (IBF).");
      setImages([
        {
          url: "/images/products/real/pink-5l-1.jpg",
          altText: "IBF liquid pack profile",
          isPrimary: true,
        },
        {
          url: "/images/products/real/pink-5l-2.jpg",
          altText: "IBF formulation spec view",
          isPrimary: false,
        },
      ]);
      const rand = Math.floor(100 + Math.random() * 899);
      setVariants([
        {
          sku: `IBF-${rand}-5L`,
          size: "5 Liter",
          color: "Fresh Alpine",
          packSize: "5 L Jerrycan",
          stock: 80,
          b2cPriceInr: "980",
          b2bPriceInr: "760",
          retailMaxQtyOverride: "4",
          moqOverride: "5",
        },
        {
          sku: `IBF-${rand}-10L`,
          size: "10 Liter",
          color: "Fresh Alpine",
          packSize: "10 L Jerrycan",
          stock: 50,
          b2cPriceInr: "1840",
          b2bPriceInr: "1420",
          retailMaxQtyOverride: "3",
          moqOverride: "4",
        },
        {
          sku: `IBF-${rand}-20L`,
          size: "20 Liter",
          color: "Fresh Alpine",
          packSize: "20 L Commercial Drum",
          stock: 30,
          b2cPriceInr: "3450",
          b2bPriceInr: "2650",
          retailMaxQtyOverride: "1",
          moqOverride: "2",
        },
      ]);
      setTiers([
        {
          minQty: 1,
          maxQty: "9",
          discountPercent: 0,
          unitPriceInr: 760,
          label: "1–9 packs",
        },
        {
          minQty: 10,
          maxQty: "49",
          discountPercent: 10,
          unitPriceInr: 684,
          label: "10–49 packs (-10%)",
        },
        {
          minQty: 50,
          maxQty: "",
          discountPercent: 18,
          unitPriceInr: 623,
          label: "50+ packs (-18%)",
        },
      ]);
    }
  }, [open, initialProduct, categories]);

  function handleTitleChange(val: string) {
    setTitle(val);
    if (!slugEditedManually) {
      setSlug(slugify(val));
    }
  }

  async function handleFileDropOrPick(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadingImage(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/v1/admin/uploads", {
          method: "POST",
          body: fd,
        });
        const data = (await res.json()) as { url?: string; error?: string };
        if (res.ok && data.url) {
          setImages((prev) => [
            ...prev,
            {
              url: data.url!,
              altText: title || file.name,
              isPrimary: prev.length === 0,
            },
          ]);
        } else {
          setError(data.error || "Image upload failed");
        }
      }
    } finally {
      setUploadingImage(false);
    }
  }

  function buildVariantMatrix() {
    const vols = matrixVolumes
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const scents = matrixFragrances
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const vList = vols.length > 0 ? vols : ["5L"];
    const sList = scents.length > 0 ? scents : ["Standard"];

    const prefix = (slug || title || "LIQ")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 6);

    const next: VariantDraft[] = [];
    for (const v of vList) {
      const liters = parseInt(v, 10) || 5;
      const multiplier = liters / 5;
      const estB2c = Math.max(50, Math.round(b2cPriceInr * multiplier));
      const estB2b = Math.max(40, Math.round(b2bBasePriceInr * multiplier));
      const packLabel =
        liters >= 20
          ? `${liters} L Commercial Drum`
          : liters >= 5
            ? `${liters} L Jerrycan`
            : `${liters} L Bottle`;

      for (const sc of sList) {
        const codeParts = [
          "IBF",
          prefix || "LIQ",
          sc.slice(0, 3).toUpperCase(),
          v.toUpperCase().replace(/[^A-Z0-9]/g, ""),
        ].filter(Boolean);
        next.push({
          sku: codeParts.join("-"),
          size: `${liters} Liter`,
          color: sc,
          packSize: packLabel,
          stock: matrixDefaultStock,
          b2cPriceInr: String(estB2c),
          b2bPriceInr: String(estB2b),
          retailMaxQtyOverride:
            liters >= 20
              ? "1"
              : liters >= 10
                ? "3"
                : liters >= 5
                  ? String(retailMaxQty)
                  : "11",
          moqOverride:
            liters >= 20
              ? "2"
              : liters >= 10
                ? "4"
                : liters >= 5
                  ? String(moq)
                  : "12",
        });
      }
    }
    setVariants(next);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const payload = {
      title,
      slug: slug || slugify(title),
      subtitle: subtitle || null,
      description,
      categoryId,
      status,
      showInHero,
      b2cPricePaise: rupeesToPaise(Number(b2cPriceInr) || 0),
      b2bBasePricePaise: rupeesToPaise(Number(b2bBasePriceInr) || 0),
      gstRatePercent: Number(globalGstRate),
      retailMaxQty: Number(retailMaxQty) || 0,
      moq: Number(moq) || 0,
      hsnCode: hsnCode || null,
      sustainabilityNote: sustainabilityNote || null,
      materialsSpec: materialsSpec || null,
      careSpec: careSpec || null,
      originSpec: originSpec || null,
      images: images.map((img, idx) => ({
        url: img.url,
        altText: img.altText,
        isPrimary: img.isPrimary,
        sortOrder: idx,
      })),
      variants: variants.map((v) => ({
        ...(v.id ? { id: v.id } : {}),
        sku: v.sku.trim().toUpperCase(),
        size: v.size.trim() || null,
        color: v.color.trim() || null,
        packSize: v.packSize.trim() || null,
        stock: Number(v.stock),
        b2cPriceOverridePaise: v.b2cPriceInr.trim()
          ? rupeesToPaise(Number(v.b2cPriceInr))
          : null,
        b2bPriceOverridePaise: v.b2bPriceInr.trim()
          ? rupeesToPaise(Number(v.b2bPriceInr))
          : null,
        retailMaxQtyOverride: v.retailMaxQtyOverride.trim()
          ? Number(v.retailMaxQtyOverride)
          : null,
        moqOverride: v.moqOverride.trim() ? Number(v.moqOverride) : null,
      })),
      b2bTiers: tiers.map((t) => ({
        minQty: Number(t.minQty),
        maxQty: t.maxQty.trim() === "" ? null : Number(t.maxQty),
        discountPercent: Number(t.discountPercent),
        unitPricePaise: rupeesToPaise(
          Math.max(
            1,
            Math.round((b2bBasePriceInr * (100 - t.discountPercent)) / 100)
          )
        ),
        label: t.label.trim() || null,
      })),
    };

    const parsed = productUpsertSchema.safeParse(payload);
    if (!parsed.success) {
      const { message, fieldErrors: fe } = extractZodFieldErrors(parsed.error);
      setFieldErrors(fe);
      setError(message);
      return;
    }

    setSaving(true);
    try {
      const url = isEditing
        ? `/api/v1/admin/products/${initialProduct!.id}`
        : "/api/v1/admin/products";
      const res = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const data = (await res.json()) as {
        error?: string;
        fieldErrors?: Record<string, string>;
      };
      if (!res.ok) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        setError(data.error || "Failed to save product");
        return;
      }

      onSaved();
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  const primaryPreviewImg =
    images.find((i) => i.isPrimary) ??
    images[0] ?? {
      url: "/images/products/real/pink-5l-1.jpg",
      altText: "Preview",
    };

  const maxDiscount =
    tiers.length > 0
      ? Math.max(...tiers.map((t) => Number(t.discountPercent) || 0))
      : 0;
  const lowestTierInr = Math.max(
    1,
    Math.round((b2bBasePriceInr * (100 - maxDiscount)) / 100)
  );

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#1A1A1A]/50 backdrop-blur-[2px]" />
        <DialogPrimitive.Content className="fixed inset-y-0 right-0 z-50 flex h-full w-full max-w-5xl flex-col border-l border-[#E2E0D8] bg-[#FAF9F6] shadow-2xl">
          <div className="flex items-center justify-between border-b border-[#E2E0D8] bg-white px-6 py-4">
            <div>
              <DialogPrimitive.Title className="text-lg font-extrabold text-[#1A1A1A]">
                {isEditing
                  ? `Edit Product: ${initialProduct?.title}`
                  : "Guided Add New Liquid Product"}
              </DialogPrimitive.Title>
              <p className="text-xs text-[#5C6460]">
                Fields marked{" "}
                <span className="text-[#C85A32] font-bold">*</span> are
                strictly validated. Configure 1L/5L/10L/20L packs and B2B tiers.
              </p>
            </div>
            <DialogPrimitive.Close className="rounded-sm p-1.5 text-[#5C6460] hover:bg-[#F3F1EA] cursor-pointer">
              <X className="h-5 w-5" />
            </DialogPrimitive.Close>
          </div>

          <form
            id="guided-product-form"
            noValidate
            onSubmit={handleSave}
            className="flex-1 overflow-y-auto p-6"
          >
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="lg:col-span-8 space-y-6">
                {/* 1. Core Info */}
                <section className="rounded-sm border border-[#E2E0D8] bg-white p-5 space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2B4C3F]">
                    1. Core Formulation Details
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField
                      label="Product Title"
                      required
                      error={fieldErrors.title}
                    >
                      <Input
                        value={title}
                        onChange={(e) => handleTitleChange(e.target.value)}
                        placeholder="IBF Pro-Enzyme Cloth Washing Liquid"
                        className={inputErrorClass(Boolean(fieldErrors.title))}
                      />
                    </FormField>

                    <FormField
                      label="SEO Slug (lowercase-hyphens)"
                      required
                      error={fieldErrors.slug}
                    >
                      <Input
                        value={slug}
                        onChange={(e) => {
                          setSlugEditedManually(true);
                          setSlug(slugify(e.target.value));
                        }}
                        placeholder="ibf-cloth-wash-pro"
                        className={`font-mono text-xs ${inputErrorClass(
                          Boolean(fieldErrors.slug)
                        )}`}
                      />
                    </FormField>

                    <FormField
                      label="Category"
                      required
                      error={fieldErrors.categoryId}
                    >
                      <select
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className={`flex h-10 w-full rounded-sm border border-[#E2E0D8] bg-white px-3 text-sm ${inputErrorClass(
                          Boolean(fieldErrors.categoryId)
                        )}`}
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </FormField>

                    <FormField label="Publish Status" required>
                      <select
                        value={status}
                        onChange={(e) =>
                          setStatus(
                            e.target.value as "ACTIVE" | "DRAFT" | "ARCHIVED"
                          )
                        }
                        className="flex h-10 w-full rounded-sm border border-[#E2E0D8] bg-white px-3 text-sm"
                      >
                        <option value="ACTIVE">ACTIVE (Live on Storefront)</option>
                        <option value="DRAFT">DRAFT (Hidden)</option>
                        <option value="ARCHIVED">ARCHIVED</option>
                      </select>
                    </FormField>
                  </div>

                  <FormField label="Subtitle">
                    <Input
                      value={subtitle}
                      onChange={(e) => setSubtitle(e.target.value)}
                      placeholder="Low-foam laundry liquid in 5L, 10L & 20L packs"
                    />
                  </FormField>

                  <FormField
                    label="Formulation Description (min 15 chars)"
                    required
                    error={fieldErrors.description}
                  >
                    <Textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className={inputErrorClass(
                        Boolean(fieldErrors.description)
                      )}
                    />
                  </FormField>

                  <FormField label="Safety / Sustainability Highlight">
                    <Input
                      value={sustainabilityNote}
                      onChange={(e) => setSustainabilityNote(e.target.value)}
                      placeholder="Phosphate-free biodegradable surfactants"
                    />
                  </FormField>

                  <label className="flex items-center gap-2.5 rounded-sm border border-[#E2E0D8] bg-[#FAF9F6] px-3 py-2.5 text-xs font-semibold text-[#1A1A1A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showInHero}
                      onChange={(e) => setShowInHero(e.target.checked)}
                      className="h-4 w-4 accent-[#D93855]"
                    />
                    <span>
                      Feature on Main Dashboard Hero Carousel (Max 4 products)
                    </span>
                  </label>
                </section>

                {/* 2. Gallery */}
                <section className="rounded-sm border border-[#E2E0D8] bg-white p-5 space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2B4C3F]">
                    2. Product Packaging Images
                  </h3>

                  <label
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      void handleFileDropOrPick(e.dataTransfer.files);
                    }}
                    className="flex cursor-pointer flex-col items-center justify-center rounded-sm border-2 border-dashed border-[#E2E0D8] bg-[#FAF9F6] p-5 text-center hover:border-[#1A1A1A]"
                  >
                    <UploadCloud className="h-6 w-6 text-[#5C6460]" />
                    <span className="mt-2 text-xs font-semibold text-[#1A1A1A]">
                      {uploadingImage
                        ? "Uploading image..."
                        : "Drag & drop images here, or click to upload (PNG, JPG, WEBP, SVG)"}
                    </span>
                    <input
                      type="file"
                      multiple
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleFileDropOrPick(e.target.files)}
                    />
                  </label>

                  <div className="flex gap-2">
                    <Input
                      value={imageUrlInput}
                      onChange={(e) => setImageUrlInput(e.target.value)}
                      placeholder="/images/products/real/pink-5l-1.jpg or https://..."
                      className="text-xs font-mono"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (!imageUrlInput.trim()) return;
                        setImages((prev) => [
                          ...prev,
                          {
                            url: imageUrlInput.trim(),
                            altText: title || "IBF Liquid Pack",
                            isPrimary: prev.length === 0,
                          },
                        ]);
                        setImageUrlInput("");
                      }}
                    >
                      Add URL
                    </Button>
                  </div>

                  {fieldErrors.images && (
                    <p className="text-xs font-semibold text-[#C85A32]">
                      {fieldErrors.images}
                    </p>
                  )}

                  <div className="space-y-2">
                    {images.map((img, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-3 rounded-sm border border-[#E2E0D8] p-2.5"
                      >
                        <img
                          src={img.url}
                          alt={img.altText}
                          className="h-14 w-12 rounded-sm border border-[#E2E0D8] object-cover"
                        />
                        <div className="flex-1 space-y-1">
                          <Input
                            value={img.altText}
                            onChange={(e) =>
                              setImages((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? { ...it, altText: e.target.value }
                                    : it
                                )
                              )
                            }
                            placeholder="Required alt text"
                            className={`h-8 text-xs ${inputErrorClass(
                              Boolean(fieldErrors[`images.${idx}.altText`])
                            )}`}
                          />
                          <p className="truncate font-mono text-[10px] text-[#5C6460]">
                            {img.url}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setImages((prev) =>
                              prev.map((it, i) => ({
                                ...it,
                                isPrimary: i === idx,
                              }))
                            )
                          }
                          className={`inline-flex items-center gap-1 rounded-sm px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                            img.isPrimary
                              ? "bg-[#2B4C3F] text-white"
                              : "bg-[#F3F1EA] text-[#5C6460]"
                          }`}
                        >
                          <Star className="h-3 w-3" />
                          {img.isPrimary ? "Primary" : "Set Primary"}
                        </button>
                        {images.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setImages((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="p-1 text-[#5C6460] hover:text-[#C85A32] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                {/* 3. Separate Retail & Wholesale Configuration + Volume Tiers */}
                <section className="rounded-sm border border-[#E2E0D8] bg-white p-5 space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2B4C3F]">
                    3. Retail &amp; Wholesale Pricing, Quantity Limits &amp; GST
                  </h3>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-sm border border-[#E2E0D8] bg-[#FAF9F6] p-3 space-y-3">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#1A1A1A]">
                        Retail Customer (B2C)
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <FormField
                          label="Retail Price (₹)"
                          required
                          error={fieldErrors.b2cPricePaise}
                        >
                          <Input
                            type="number"
                            min={1}
                            value={b2cPriceInr}
                            onChange={(e) =>
                              setB2cPriceInr(Number(e.target.value))
                            }
                            className={`font-mono bg-white ${inputErrorClass(
                              Boolean(fieldErrors.b2cPricePaise)
                            )}`}
                          />
                        </FormField>

                        <FormField
                          label="Max Retail Qty"
                          required
                          error={fieldErrors.retailMaxQty}
                        >
                          <Input
                            type="number"
                            min={1}
                            value={retailMaxQty}
                            onChange={(e) =>
                              setRetailMaxQty(Number(e.target.value))
                            }
                            className={`font-mono bg-white ${inputErrorClass(
                              Boolean(fieldErrors.retailMaxQty)
                            )}`}
                          />
                        </FormField>
                      </div>
                    </div>

                    <div className="rounded-sm border border-[#2B4C3F]/30 bg-[#2B4C3F]/5 p-3 space-y-3">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#2B4C3F]">
                        Wholesaler Customer (B2B)
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <FormField
                          label="Wholesale Price (₹)"
                          required
                          error={fieldErrors.b2bBasePricePaise}
                        >
                          <Input
                            type="number"
                            min={1}
                            value={b2bBasePriceInr}
                            onChange={(e) =>
                              setB2bBasePriceInr(Number(e.target.value))
                            }
                            className={`font-mono bg-white ${inputErrorClass(
                              Boolean(fieldErrors.b2bBasePricePaise)
                            )}`}
                          />
                        </FormField>

                        <FormField
                          label="Wholesale Min Qty (MOQ)"
                          required
                          error={fieldErrors.moq}
                        >
                          <Input
                            type="number"
                            min={1}
                            value={moq}
                            onChange={(e) => setMoq(Number(e.target.value))}
                            className={`font-mono bg-white ${inputErrorClass(
                              Boolean(fieldErrors.moq)
                            )}`}
                          />
                        </FormField>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-sm border border-[#E2E0D8] bg-[#FAF9F6] px-3 py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#5C6460]">
                          Global Store GST
                        </div>
                        <div className="font-mono text-sm font-bold text-[#1A1A1A]">
                          {globalGstRate}% (Applied to all products)
                        </div>
                      </div>
                      <a
                        href="/admin/settings"
                        className="text-xs font-semibold text-[#2B4C3F] underline underline-offset-4 shrink-0"
                      >
                        Configure →
                      </a>
                    </div>

                    <FormField
                      label="HSN (4/6/8 digits)"
                      error={fieldErrors.hsnCode}
                    >
                      <Input
                        value={hsnCode}
                        onChange={(e) =>
                          setHsnCode(e.target.value.replace(/\D/g, ""))
                        }
                        placeholder="34029011"
                        className={`font-mono ${inputErrorClass(
                          Boolean(fieldErrors.hsnCode)
                        )}`}
                      />
                    </FormField>
                  </div>

                  {/* Volume Tiers */}
                  <div className="border-t border-[#E2E0D8] pt-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-[#1A1A1A]">
                          B2B Volume Tier Discounts (Applied across 5L / 10L / 20L packs)
                        </span>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setTiers((prev) => [
                            ...prev,
                            {
                              minQty:
                                (prev[prev.length - 1]?.minQty ?? 0) + 10,
                              maxQty: "",
                              discountPercent: 15,
                              unitPriceInr: Math.round(b2bBasePriceInr * 0.85),
                              label: "",
                            },
                          ])
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Tier
                      </Button>
                    </div>

                    <div className="mt-3 space-y-2">
                      <div className="grid grid-cols-12 gap-2 text-[10px] font-bold uppercase text-[#5C6460]">
                        <span className="col-span-2">Min Qty</span>
                        <span className="col-span-2">Max Qty</span>
                        <span className="col-span-3">Discount % off B2B</span>
                        <span className="col-span-4">Tier Label</span>
                        <span className="col-span-1" />
                      </div>
                      {tiers.map((tier, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-12 items-center gap-2"
                        >
                          <div className="col-span-2">
                            <Input
                              type="number"
                              min={1}
                              value={tier.minQty}
                              onChange={(e) =>
                                setTiers((prev) =>
                                  prev.map((t, i) =>
                                    i === idx
                                      ? { ...t, minQty: Number(e.target.value) }
                                      : t
                                  )
                                )
                              }
                              className={`h-8 font-mono text-xs ${inputErrorClass(
                                Boolean(fieldErrors[`b2bTiers.${idx}.minQty`])
                              )}`}
                            />
                          </div>
                          <div className="col-span-2">
                            <Input
                              value={tier.maxQty}
                              onChange={(e) =>
                                setTiers((prev) =>
                                  prev.map((t, i) =>
                                    i === idx ? { ...t, maxQty: e.target.value } : t
                                  )
                                )
                              }
                              placeholder="∞"
                              className={`h-8 font-mono text-xs ${inputErrorClass(
                                Boolean(fieldErrors[`b2bTiers.${idx}.maxQty`])
                              )}`}
                            />
                          </div>
                          <div className="col-span-3">
                            <Input
                              type="number"
                              min={0}
                              max={90}
                              value={tier.discountPercent}
                              onChange={(e) =>
                                setTiers((prev) =>
                                  prev.map((t, i) =>
                                    i === idx
                                      ? {
                                          ...t,
                                          discountPercent: Number(e.target.value),
                                        }
                                      : t
                                  )
                                )
                              }
                              className="h-8 font-mono text-xs"
                            />
                          </div>
                          <div className="col-span-4">
                            <Input
                              value={tier.label}
                              onChange={(e) =>
                                setTiers((prev) =>
                                  prev.map((t, i) =>
                                    i === idx ? { ...t, label: e.target.value } : t
                                  )
                                )
                              }
                              placeholder="e.g. 10–49 packs (-10%)"
                              className="h-8 text-xs"
                            />
                          </div>
                          <div className="col-span-1 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setTiers((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="text-[#5C6460] hover:text-[#C85A32] cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

                {/* 4. Pack Size & Volume Variant Matrix */}
                <section className="rounded-sm border border-[#E2E0D8] bg-white p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#2B4C3F]">
                      <Grid className="h-3.5 w-3.5" />
                      4. Pack Sizes (1L / 5L / 10L / 20L) &amp; Stock
                    </h3>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setVariants((prev) => [
                          ...prev,
                          {
                            sku: `IBF-SKU-${prev.length + 1}`,
                            size: "5 Liter",
                            color: "Fresh",
                            packSize: "5 L Jerrycan",
                            stock: 40,
                            b2cPriceInr: String(b2cPriceInr),
                            b2bPriceInr: String(b2bBasePriceInr),
                            retailMaxQtyOverride: String(retailMaxQty),
                            moqOverride: String(moq),
                          },
                        ])
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Pack Variant
                    </Button>
                  </div>

                  {!isEditing && (
                    <div className="rounded-sm bg-[#F3F1EA] p-3 space-y-3">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <Input
                          value={matrixVolumes}
                          onChange={(e) => setMatrixVolumes(e.target.value)}
                          placeholder="Volumes: 5L, 10L, 20L"
                          className="h-8 bg-white text-xs"
                        />
                        <Input
                          value={matrixFragrances}
                          onChange={(e) => setMatrixFragrances(e.target.value)}
                          placeholder="Fragrance: Fresh Alpine"
                          className="h-8 bg-white text-xs"
                        />
                        <Input
                          type="number"
                          value={matrixDefaultStock}
                          onChange={(e) =>
                            setMatrixDefaultStock(Number(e.target.value))
                          }
                          placeholder="Initial Stock"
                          className="h-8 bg-white font-mono text-xs"
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="forest"
                        onClick={buildVariantMatrix}
                      >
                        Generate 5L / 10L / 20L Matrix
                      </Button>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="grid grid-cols-12 gap-2 text-[10px] font-bold uppercase text-[#5C6460]">
                      <span className="col-span-2">SKU *</span>
                      <span className="col-span-2">Pack Label *</span>
                      <span className="col-span-2">B2C (₹)</span>
                      <span className="col-span-1">Max Qty</span>
                      <span className="col-span-2">B2B (₹)</span>
                      <span className="col-span-1">B2B MOQ</span>
                      <span className="col-span-1">Stock *</span>
                      <span className="col-span-1" />
                    </div>
                    {variants.map((v, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-12 items-center gap-2"
                      >
                        <div className="col-span-2">
                          <Input
                            value={v.sku}
                            onChange={(e) =>
                              setVariants((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? {
                                        ...it,
                                        sku: e.target.value
                                          .toUpperCase()
                                          .replace(/[^A-Z0-9-]/g, ""),
                                      }
                                    : it
                                )
                              )
                            }
                            placeholder="IBF-CWL-5L"
                            className={`h-8 font-mono text-xs ${inputErrorClass(
                              Boolean(fieldErrors[`variants.${idx}.sku`])
                            )}`}
                          />
                        </div>
                        <div className="col-span-2">
                          <Input
                            value={v.packSize}
                            onChange={(e) =>
                              setVariants((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? {
                                        ...it,
                                        packSize: e.target.value,
                                        size: e.target.value,
                                      }
                                    : it
                                )
                              )
                            }
                            placeholder="5 L Jerrycan"
                            className={`h-8 text-xs ${inputErrorClass(
                              Boolean(fieldErrors[`variants.${idx}.packSize`])
                            )}`}
                          />
                        </div>
                        <div className="col-span-2">
                          <Input
                            type="number"
                            value={v.b2cPriceInr}
                            onChange={(e) =>
                              setVariants((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? { ...it, b2cPriceInr: e.target.value }
                                    : it
                                )
                              )
                            }
                            placeholder="980"
                            className="h-8 font-mono text-xs"
                          />
                        </div>
                        <div className="col-span-1">
                          <Input
                            type="number"
                            min={1}
                            value={v.retailMaxQtyOverride}
                            onChange={(e) =>
                              setVariants((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? {
                                        ...it,
                                        retailMaxQtyOverride: e.target.value,
                                      }
                                    : it
                                )
                              )
                            }
                            placeholder={String(retailMaxQty)}
                            className="h-8 font-mono text-xs"
                          />
                        </div>
                        <div className="col-span-2">
                          <Input
                            type="number"
                            value={v.b2bPriceInr}
                            onChange={(e) =>
                              setVariants((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? { ...it, b2bPriceInr: e.target.value }
                                    : it
                                )
                              )
                            }
                            placeholder="760"
                            className={`h-8 font-mono text-xs ${inputErrorClass(
                              Boolean(
                                fieldErrors[
                                  `variants.${idx}.b2bPriceOverridePaise`
                                ]
                              )
                            )}`}
                          />
                        </div>
                        <div className="col-span-1">
                          <Input
                            type="number"
                            min={1}
                            value={v.moqOverride}
                            onChange={(e) =>
                              setVariants((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? { ...it, moqOverride: e.target.value }
                                    : it
                                )
                              )
                            }
                            placeholder={String(moq)}
                            className="h-8 font-mono text-xs"
                          />
                        </div>
                        <div className="col-span-1">
                          <Input
                            type="number"
                            min={0}
                            value={v.stock}
                            onChange={(e) =>
                              setVariants((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? { ...it, stock: Number(e.target.value) }
                                    : it
                                )
                              )
                            }
                            className={`h-8 font-mono text-xs ${inputErrorClass(
                              Boolean(fieldErrors[`variants.${idx}.stock`])
                            )}`}
                          />
                        </div>
                        <div className="col-span-1 text-right">
                          {variants.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setVariants((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="text-[#5C6460] hover:text-[#C85A32] cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* 5. Technical Specs */}
                <section className="rounded-sm border border-[#E2E0D8] bg-white p-5 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2B4C3F]">
                    5. Formulation &amp; Dilution Accordions (Optional)
                  </h3>
                  <Textarea
                    value={materialsSpec}
                    onChange={(e) => setMaterialsSpec(e.target.value)}
                    placeholder="Active surfactant %, enzymes, pH level..."
                    className="min-h-[60px] text-xs"
                  />
                  <Textarea
                    value={careSpec}
                    onChange={(e) => setCareSpec(e.target.value)}
                    placeholder="Dosage, dilution ratio, and storage instructions..."
                    className="min-h-[60px] text-xs"
                  />
                  <Input
                    value={originSpec}
                    onChange={(e) => setOriginSpec(e.target.value)}
                    placeholder="Origin & batch testing details"
                    className="text-xs"
                  />
                </section>
              </div>

              {/* Right 4 Cols: Live Storefront Card Preview */}
              <div className="lg:col-span-4">
                <div className="sticky top-0 rounded-sm border border-[#E2E0D8] bg-white p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#5C6460]">
                      Live IBF Card Preview
                    </span>
                    <Badge variant={status === "ACTIVE" ? "forest" : "stone"}>
                      {status}
                    </Badge>
                  </div>

                  <div className="rounded-sm border border-[#E2E0D8] bg-[#FAF9F6] p-3">
                    <div className="relative aspect-[4/5] overflow-hidden rounded-sm border border-[#E2E0D8] bg-[#F3F1EA]">
                      <img
                        src={primaryPreviewImg.url}
                        alt={primaryPreviewImg.altText}
                        className="h-full w-full object-cover"
                      />
                      <Badge
                        variant="stone"
                        className="absolute left-2.5 top-2.5 bg-[#FAF9F6]/90"
                      >
                        {categories.find((c) => c.id === categoryId)?.name ||
                          "Category"}
                      </Badge>
                    </div>
                    <div className="mt-3">
                      <p className="text-sm font-bold text-[#1A1A1A]">
                        {title || "Untitled IBF Formulation"}
                      </p>
                      <p className="mt-1 font-mono text-[11px] font-semibold text-[#5C6460]">
                        Packs:{" "}
                        {variants
                          .map((v) => v.packSize || v.size || v.sku)
                          .join(" • ")}
                      </p>
                      {sustainabilityNote && (
                        <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-[#2B4C3F]">
                          <Leaf className="h-3 w-3 shrink-0" />
                          <span className="line-clamp-1">
                            {sustainabilityNote}
                          </span>
                        </p>
                      )}
                      <div className="mt-3 flex items-baseline justify-between border-t border-[#E2E0D8] pt-2">
                        <span className="font-mono text-sm font-bold tabular-nums">
                          From{" "}
                          {formatPaise(rupeesToPaise(Number(b2cPriceInr) || 0))}
                        </span>
                        <span className="font-mono text-[11px] text-[#5C6460] tabular-nums">
                          B2B from{" "}
                          {formatPaise(rupeesToPaise(lowestTierInr || 0))}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[10px] text-[#5C6460]">
                        Retail max {retailMaxQty} • Wholesale MOQ {moq}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </form>

          <div className="flex items-center justify-between border-t border-[#E2E0D8] bg-white px-6 py-4">
            <div className="text-xs font-semibold text-[#C85A32]">
              {error && <span>{error}</span>}
            </div>
            <div className="flex gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="guided-product-form"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : isEditing
                    ? "Save Product Changes"
                    : "Create Product"}
              </Button>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
