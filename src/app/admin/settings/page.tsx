"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  MapPin,
  PenTool,
  Percent,
  Save,
  SlidersHorizontal,
  Store,
  Trash2,
  UploadCloud,
} from "lucide-react";
import {
  extractZodFieldErrors,
  storeConfigUpdateSchema,
} from "@/lib/core/schemas";
import { AdminShell } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/button";
import { FormField, inputErrorClass } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";

interface StoreSettingsData {
  id: string;
  defaultGstRate: number;
  razorpayEnabled: boolean;
  shopPickupAddress?: string | null;
  authoritySignatureUrl?: string | null;
  updatedBy?: string | null;
  updatedAt?: string;
}

const GST_SLABS = [0, 5, 12, 18, 28];

export default function AdminSettingsPage() {
  const [gstRate, setGstRate] = useState<string>("18");
  const [razorpayEnabled, setRazorpayEnabled] = useState<boolean>(true);
  const [shopPickupAddress, setShopPickupAddress] = useState<string>("");
  const [signatureUrl, setSignatureUrl] = useState<string>("");
  const [uploadingSig, setUploadingSig] = useState(false);
  const [updatedInfo, setUpdatedInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/v1/admin/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { settings?: StoreSettingsData }) => {
        if (d.settings) {
          setGstRate(String(d.settings.defaultGstRate));
          setRazorpayEnabled(d.settings.razorpayEnabled ?? true);
          setShopPickupAddress(d.settings.shopPickupAddress ?? "");
          setSignatureUrl(d.settings.authoritySignatureUrl ?? "");
          if (d.settings.updatedBy) {
            setUpdatedInfo(
              `Last updated by ${d.settings.updatedBy}${
                d.settings.updatedAt
                  ? ` on ${new Date(d.settings.updatedAt).toLocaleString("en-IN")}`
                  : ""
              }`
            );
          }
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function persistSettings(
    nextGstRate: number,
    nextRazorpayEnabled: boolean,
    nextShopAddress: string | null,
    nextSignatureUrl: string | null,
    successNote: string
  ) {
    setSaving(true);
    try {
      const res = await fetch("/api/v1/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          defaultGstRate: nextGstRate,
          razorpayEnabled: nextRazorpayEnabled,
          shopPickupAddress: nextShopAddress,
          authoritySignatureUrl: nextSignatureUrl,
        }),
      });
      const data = (await res.json()) as {
        settings?: StoreSettingsData;
        error?: string;
        fieldErrors?: Record<string, string>;
      };
      if (!res.ok) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        setError(data.error || "Failed to update settings");
        return false;
      }

      if (data.settings) {
        setGstRate(String(data.settings.defaultGstRate));
        setRazorpayEnabled(data.settings.razorpayEnabled ?? true);
        setShopPickupAddress(data.settings.shopPickupAddress ?? "");
        setSignatureUrl(data.settings.authoritySignatureUrl ?? "");
        setUpdatedInfo(
          `Updated settings (GST ${data.settings.defaultGstRate}%, Razorpay ${
            data.settings.razorpayEnabled ? "ON" : "OFF"
          }) by ${data.settings.updatedBy || "Admin"}`
        );
      }
      setSavedMsg(successNote);
      return true;
    } finally {
      setSaving(false);
    }
  }

  async function handleSignatureUpload(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingSig(true);
    setError(null);
    setSavedMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/v1/admin/uploads", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error || "Signature image upload failed");
        return;
      }
      setSignatureUrl(data.url);
      const validGst = Number(gstRate);
      if (Number.isInteger(validGst) && validGst >= 0 && validGst <= 28) {
        await persistSettings(
          validGst,
          razorpayEnabled,
          shopPickupAddress.trim() || null,
          data.url,
          "Authority signature uploaded and applied to invoices."
        );
      }
    } finally {
      setUploadingSig(false);
    }
  }

  async function handleRemoveSignature() {
    setError(null);
    setSavedMsg(null);
    setSignatureUrl("");
    const validGst = Number(gstRate);
    if (Number.isInteger(validGst) && validGst >= 0 && validGst <= 28) {
      await persistSettings(
        validGst,
        razorpayEnabled,
        shopPickupAddress.trim() || null,
        null,
        "Authority signature removed from invoices."
      );
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSavedMsg(null);

    const parsed = storeConfigUpdateSchema.safeParse({
      defaultGstRate: gstRate === "" ? -1 : Number(gstRate),
      razorpayEnabled,
      shopPickupAddress: shopPickupAddress.trim() || null,
      authoritySignatureUrl: signatureUrl.trim() || null,
    });

    if (!parsed.success) {
      const { message, fieldErrors: fe } = extractZodFieldErrors(parsed.error);
      setFieldErrors(fe);
      setError(message);
      return;
    }

    await persistSettings(
      parsed.data.defaultGstRate,
      parsed.data.razorpayEnabled,
      parsed.data.shopPickupAddress ?? null,
      parsed.data.authoritySignatureUrl ?? null,
      "Store settings saved and applied across storefront checkout, pricing, and GST invoices."
    );
  }

  return (
    <AdminShell
      title="Store Configuration"
      subtitle="Centralized admin options applied globally across the IBF catalog, pricing, and printed Tax Invoices."
    >
      <div className="max-w-3xl space-y-6">
        <form
          noValidate
          onSubmit={handleSave}
          className="rounded-sm border border-[#E2E0D8] bg-white p-6 space-y-6"
        >
          {/* 0. Payment Mode (Razorpay Online vs Store Pickup) */}
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E0D8] pb-4">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-[#2B4C3F]/10 text-[#2B4C3F]">
                  {razorpayEnabled ? (
                    <CreditCard className="h-4 w-4" />
                  ) : (
                    <Store className="h-4 w-4" />
                  )}
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#1A1A1A]">
                    Razorpay Online Payment Mode
                  </h2>
                  <p className="mt-0.5 text-xs text-[#5C6460]">
                    Turn <strong>ON</strong> for online Razorpay checkout with
                    delivery address. Turn <strong>OFF</strong> for In-Store
                    Pickup (no address needed; customer visits IBF shop within 7
                    days with Order ID &amp; stock deducts on &ldquo;Mark as
                    Paid&rdquo;).
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={razorpayEnabled}
                onClick={() => {
                  setRazorpayEnabled((v) => !v);
                  setSavedMsg(null);
                }}
                className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors ${
                  razorpayEnabled ? "bg-[#2B4C3F]" : "bg-[#C85A32]"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    razorpayEnabled ? "translate-x-6" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>

            {!loading && (
              <div className="space-y-3">
                <div
                  className={`rounded-sm border px-3.5 py-2.5 text-xs font-medium ${
                    razorpayEnabled
                      ? "border-[#2B4C3F]/30 bg-[#2B4C3F]/8 text-[#2B4C3F]"
                      : "border-[#C85A32]/30 bg-[#C85A32]/10 text-[#C85A32]"
                  }`}
                >
                  {razorpayEnabled
                    ? "Active Mode: ONLINE (Razorpay Checkout + Delivery Address + Instant Stock Hold)"
                    : "Active Mode: STORE PICKUP / PAY AT SHOP (No Customer Address Required • 7-Day Pickup Expiry • Stock Updates When Admin Marks Paid)"}
                </div>

                <FormField
                  label="IBF Shop Pickup Address (Shown on Store Pickup Orders & Raw Slips)"
                  error={fieldErrors.shopPickupAddress}
                >
                  <div className="relative">
                    <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#5C6460]" />
                    <Input
                      value={shopPickupAddress}
                      onChange={(e) => {
                        setShopPickupAddress(e.target.value);
                        setSavedMsg(null);
                      }}
                      placeholder="Plot 18, Industrial Formulation Park, Maharashtra 411001"
                      className="pl-9"
                    />
                  </div>
                </FormField>
              </div>
            )}
          </div>

          {/* 1. Uniform GST Rate */}
          <div className="space-y-4 border-t border-[#E2E0D8] pt-6">
            <div className="flex items-start gap-3 border-b border-[#E2E0D8] pb-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-[#2B4C3F]/10 text-[#2B4C3F]">
                <Percent className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-bold text-[#1A1A1A]">
                  Uniform GST Rate Across All Products
                </h2>
                <p className="mt-0.5 text-xs text-[#5C6460]">
                  Applies uniformly across every IBF liquid product, cart tax
                  breakdown, and generated invoice.
                </p>
              </div>
            </div>

            {loading ? (
              <p className="text-xs text-[#5C6460]">Loading configuration...</p>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
                <FormField
                  label="Store-Wide GST Rate (%)"
                  required
                  error={fieldErrors.defaultGstRate}
                >
                  <Input
                    type="number"
                    min={0}
                    max={28}
                    step={1}
                    value={gstRate}
                    onChange={(e) => {
                      setGstRate(e.target.value);
                      setSavedMsg(null);
                      setFieldErrors({});
                    }}
                    placeholder="18"
                    className={`font-mono text-base font-bold ${inputErrorClass(
                      Boolean(fieldErrors.defaultGstRate)
                    )}`}
                  />
                </FormField>

                <div className="space-y-1.5">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[#5C6460]">
                    Quick Select Slab
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {GST_SLABS.map((slab) => (
                      <button
                        key={slab}
                        type="button"
                        onClick={() => {
                          setGstRate(String(slab));
                          setSavedMsg(null);
                          setFieldErrors({});
                        }}
                        className={`rounded-sm border px-3 py-1.5 font-mono text-xs font-bold transition cursor-pointer ${
                          Number(gstRate) === slab
                            ? "border-[#1A1A1A] bg-[#1A1A1A] text-white"
                            : "border-[#E2E0D8] bg-[#FAF9F6] text-[#1A1A1A] hover:border-[#1A1A1A]"
                        }`}
                      >
                        {slab}%
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. Authorized Signatory Signature Upload */}
          {!loading && (
            <div className="space-y-4 border-t border-[#E2E0D8] pt-6">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-[#2B4C3F]/10 text-[#2B4C3F]">
                  <PenTool className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#1A1A1A]">
                    Authority Signature (Printed Invoice)
                  </h2>
                  <p className="mt-0.5 text-xs text-[#5C6460]">
                    Upload the authorized signatory signature image (PNG, JPG,
                    WEBP, or SVG). It appears right above &ldquo;Authorized
                    Signatory&rdquo; on every printed Tax Invoice.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-center">
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-sm border-2 border-dashed border-[#E2E0D8] bg-[#FAF9F6] p-5 text-center hover:border-[#1A1A1A]">
                  <UploadCloud className="h-6 w-6 text-[#5C6460]" />
                  <span className="mt-2 text-xs font-semibold text-[#1A1A1A]">
                    {uploadingSig
                      ? "Uploading signature..."
                      : "Click to upload signature image (PNG/JPG/WEBP)"}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="hidden"
                    onChange={(e) => void handleSignatureUpload(e)}
                  />
                </label>

                <div className="rounded-sm border border-[#E2E0D8] bg-white p-3 text-center">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#5C6460]">
                    Invoice Signatory Preview
                  </div>
                  <div className="mt-2 flex h-20 items-center justify-center border border-[#E2E0D8] bg-white p-2">
                    {signatureUrl ? (
                      <img
                        key={signatureUrl}
                        src={signatureUrl}
                        alt="Authorized signatory signature"
                        className="max-h-16 max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-[11px] italic text-[#5C6460]">
                        No signature uploaded yet
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] font-semibold text-[#1A1A1A]">
                    <span>Authorized Signatory</span>
                    {signatureUrl && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveSignature()}
                        className="inline-flex items-center gap-1 text-[#C85A32] hover:underline cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
              {fieldErrors.authoritySignatureUrl && (
                <p className="text-xs font-semibold text-[#C85A32]">
                  {fieldErrors.authoritySignatureUrl}
                </p>
              )}
            </div>
          )}

          {updatedInfo && (
            <p className="font-mono text-[11px] text-[#5C6460]">{updatedInfo}</p>
          )}

          {error && (
            <p className="rounded-sm bg-[#C85A32]/10 px-3 py-2 text-xs font-semibold text-[#C85A32]">
              {error}
            </p>
          )}

          {savedMsg && (
            <div className="flex items-center gap-2 rounded-sm border border-[#2B4C3F]/30 bg-[#2B4C3F]/10 px-3 py-2.5 text-xs font-semibold text-[#2B4C3F]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{savedMsg}</span>
            </div>
          )}

          <div className="flex justify-end border-t border-[#E2E0D8] pt-4">
            <Button
              type="submit"
              disabled={saving || loading || uploadingSig}
              className="gap-2"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving Configuration..." : "Save Store Settings"}
            </Button>
          </div>
        </form>

        <div className="rounded-sm border border-dashed border-[#E2E0D8] bg-[#FAF9F6] p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5C6460]">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Store Options Registry
          </div>
          <p className="mt-1.5 text-xs text-[#5C6460]">
            Additional store-level configuration parameters can be managed from
            this centralized Admin Options screen.
          </p>
        </div>
      </div>
    </AdminShell>
  );
}
