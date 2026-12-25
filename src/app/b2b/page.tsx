"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Building2, CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import {
  INDIAN_STATES,
  extractStateCodeFromGstin,
} from "@/lib/core/format";
import {
  b2bOnboardingSchema,
  extractZodFieldErrors,
} from "@/lib/core/schemas";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { FormField, inputErrorClass } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";

interface UserMeResponse {
  user?: {
    role: string;
    b2bStatus: string;
    name: string;
    email: string;
    b2bProfile?: {
      companyName: string;
      gstin: string;
      stateCode: string;
      reviewNotes?: string | null;
    } | null;
  };
}

export default function B2BOnboardingPage() {
  const { data: session, status, update } = useSession();
  const sessionUser = session?.user as
    | {
        name?: string;
        email?: string;
        role?: string;
        b2bStatus?: string;
        companyName?: string | null;
        gstin?: string | null;
      }
    | undefined;

  const [me, setMe] = useState<UserMeResponse["user"] | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [gstin, setGstin] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("");
  const [stateCode, setStateCode] = useState("27");
  const [postalCode, setPostalCode] = useState("");
  const [shippingSameAsBilling, setShippingSameAsBilling] = useState(true);
  const [shipLine1, setShipLine1] = useState("");
  const [shipCity, setShipCity] = useState("");
  const [shipStateCode, setShipStateCode] = useState("27");
  const [shipPostalCode, setShipPostalCode] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<Record<
    string,
    unknown
  > | null>(null);
  const prefilledContactRef = useRef(false);

  useEffect(() => {
    if (sessionUser?.name && !prefilledContactRef.current) {
      prefilledContactRef.current = true;
      setContactName(sessionUser.name);
    }
  }, [sessionUser?.name]);

  const effectiveB2bStatus = me?.b2bStatus ?? sessionUser?.b2bStatus ?? "NONE";
  const effectiveCompanyName =
    me?.b2bProfile?.companyName ?? sessionUser?.companyName ?? "";
  const effectiveGstin = me?.b2bProfile?.gstin ?? sessionUser?.gstin ?? "";
  const loadingMe = false;

  function handleGstinChange(val: string) {
    const upper = val.toUpperCase().replace(/[^A-Z0-9]/g, "");
    setGstin(upper);
    const extracted = extractStateCodeFromGstin(upper);
    if (extracted) {
      setStateCode(extracted);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSuccessMsg(null);

    const candidate = {
      companyName,
      gstin,
      contactName,
      contactPhone,
      billingAddress: {
        label: "Registered Business Billing",
        type: "BILLING" as const,
        fullName: companyName,
        phone: contactPhone,
        line1,
        line2: line2 || null,
        city,
        stateCode,
        postalCode,
        country: "India" as const,
        isDefault: true,
      },
      shippingSameAsBilling,
      ...(shippingSameAsBilling
        ? {}
        : {
            shippingAddress: {
              label: "Warehouse Shipping",
              type: "SHIPPING" as const,
              fullName: contactName,
              phone: contactPhone,
              line1: shipLine1,
              city: shipCity,
              stateCode: shipStateCode,
              postalCode: shipPostalCode,
              country: "India" as const,
              isDefault: true,
            },
          }),
    };

    const parsed = b2bOnboardingSchema.safeParse(candidate);
    if (!parsed.success) {
      const { message, fieldErrors: fe } = extractZodFieldErrors(parsed.error);
      setFieldErrors(fe);
      setError(message);
      return;
    }

    setPendingPayload(parsed.data);
    setConfirmOpen(true);
  }

  function resetFormToBlank() {
    setCompanyName("");
    setGstin("");
    setContactName("");
    setContactPhone("");
    setLine1("");
    setLine2("");
    setCity("");
    setStateCode("27");
    setPostalCode("");
    setShippingSameAsBilling(true);
    setShipLine1("");
    setShipCity("");
    setShipStateCode("27");
    setShipPostalCode("");
    setFieldErrors({});
    setError(null);
  }

  async function confirmAndSubmitApplication() {
    if (!pendingPayload || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/b2b/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pendingPayload),
      });

      const data = (await res.json()) as {
        message?: string;
        error?: string;
        fieldErrors?: Record<string, string>;
      };
      if (!res.ok) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        setError(data.error || "Failed to submit application");
        setConfirmOpen(false);
        setPendingPayload(null);
      } else {
        setConfirmOpen(false);
        setPendingPayload(null);
        resetFormToBlank();
        setSuccessMsg(
          data.message || "B2B wholesale application submitted for review."
        );
        await update();
        const refreshed = await fetch("/api/v1/auth/me").then((r) => r.json());
        if (refreshed.user) setMe(refreshed.user);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <StorefrontShell>
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="border-b border-[#E2E0D8] pb-8">
          <Badge variant="forest">IBF Wholesale Partner Program</Badge>
          <h1 className="mt-3 text-3xl font-extrabold text-[#1A1A1A] sm:text-4xl">
            B2B Partner &amp; GSTIN Onboarding
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#5C6460]">
            Register your laundry, hotel, catering, or retail distribution
            business with Ilentine Beltin Filtec (IBF) to unlock volume tiers on
            5L, 10L &amp; 20L liquid packs and GST tax invoices.
          </p>
        </div>

        {status === "unauthenticated" ? (
          <div className="mt-8 rounded-sm border border-[#E2E0D8] bg-white p-8">
            <h2 className="text-lg font-bold text-[#1A1A1A]">
              Sign in or create an account first
            </h2>
            <p className="mt-1 text-sm text-[#5C6460]">
              To link your company GSTIN and wholesale pricing tiers, please sign
              in or register an account first.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/login?callbackUrl=/b2b">
                <Button>Sign In / Register</Button>
              </Link>
              <Link href="/products">
                <Button variant="outline">Browse Liquid Catalog</Button>
              </Link>
            </div>
          </div>
        ) : loadingMe ? (
          <p className="py-12 text-sm text-[#5C6460]">Loading account status...</p>
        ) : effectiveB2bStatus === "APPROVED" ? (
          <div className="mt-8 rounded-sm border border-[#2B4C3F]/30 bg-[#2B4C3F]/10 p-5 sm:p-8">
            <div className="flex items-center gap-2.5 text-[#2B4C3F]">
              <ShieldCheck className="h-6 w-6 shrink-0" />
              <h2 className="text-xl font-bold">Wholesale Account Verified</h2>
            </div>
            <p className="mt-2 text-sm text-[#1A1A1A] break-words">
              <strong>{effectiveCompanyName}</strong> (GSTIN:{" "}
              <span className="font-mono">{effectiveGstin}</span>) is
              approved. Volume tier discounts and MOQ ordering are active across
              all IBF packs.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/products">
                <Button variant="forest">Shop Wholesale Liquids</Button>
              </Link>
              <Link href="/account">
                <Button variant="outline">View Account &amp; Invoices</Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-8 space-y-6">
            {effectiveB2bStatus === "PENDING" && (
              <div className="flex items-start gap-3 rounded-sm border border-[#C85A32]/30 bg-[#C85A32]/10 p-5">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#C85A32]" />
                <div>
                  <h3 className="text-sm font-bold text-[#1A1A1A]">
                    Application Pending Admin Verification
                  </h3>
                  <p className="mt-1 text-xs text-[#5C6460]">
                    Company: <strong>{effectiveCompanyName}</strong> •
                    GSTIN:{" "}
                    <span className="font-mono">{effectiveGstin}</span>. Your
                    wholesale GST application is currently under review by our
                    team and wholesale pricing will activate once approved.
                  </p>
                </div>
              </div>
            )}

            {successMsg && (
              <div className="flex items-start gap-3 rounded-sm border border-[#2B4C3F]/30 bg-[#2B4C3F]/10 p-5 text-[#2B4C3F]">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
                <p className="text-sm font-medium">{successMsg}</p>
              </div>
            )}

            <form
              noValidate
              onSubmit={handleSubmit}
              className="rounded-sm border border-[#E2E0D8] bg-white p-4 sm:p-8 space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E0D8] pb-4">
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 shrink-0 text-[#2B4C3F]" />
                  <h2 className="text-lg font-bold text-[#1A1A1A]">
                    Business &amp; GST Registration Details
                  </h2>
                </div>
                <span className="text-[11px] text-[#5C6460]">
                  <span className="text-[#C85A32] font-bold">*</span> Required
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  label="Registered Legal Company Name"
                  required
                  error={fieldErrors.companyName}
                >
                  <Input
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Sapphire Hospitality LLP"
                    className={inputErrorClass(Boolean(fieldErrors.companyName))}
                  />
                </FormField>

                <FormField
                  label="15-Digit Indian GSTIN"
                  required
                  error={fieldErrors.gstin}
                  hint="Format: 27AABCS4412F1Z3"
                >
                  <Input
                    maxLength={15}
                    value={gstin}
                    onChange={(e) => handleGstinChange(e.target.value)}
                    placeholder="27AABCS4412F1Z3"
                    className={`font-mono uppercase ${inputErrorClass(
                      Boolean(fieldErrors.gstin)
                    )}`}
                  />
                </FormField>

                <FormField
                  label="Authorized Buyer Name"
                  required
                  error={fieldErrors.contactName}
                >
                  <Input
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className={inputErrorClass(Boolean(fieldErrors.contactName))}
                  />
                </FormField>

                <FormField
                  label="10-Digit Business Mobile"
                  required
                  error={fieldErrors.contactPhone}
                >
                  <Input
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="9876522334"
                    className={inputErrorClass(
                      Boolean(fieldErrors.contactPhone)
                    )}
                  />
                </FormField>
              </div>

              <div className="border-t border-[#E2E0D8] pt-5">
                <h3 className="text-sm font-bold text-[#1A1A1A]">
                  Registered Billing Address (Must Match GSTIN State)
                </h3>
                <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    label="Street / Building Address"
                    required
                    error={fieldErrors["billingAddress.line1"]}
                    className="sm:col-span-2"
                  >
                    <Input
                      value={line1}
                      onChange={(e) => setLine1(e.target.value)}
                      placeholder="Suite 304, Ballard Estate"
                      className={inputErrorClass(
                        Boolean(fieldErrors["billingAddress.line1"])
                      )}
                    />
                  </FormField>

                  <FormField
                    label="Address Line 2 (Optional)"
                    error={fieldErrors["billingAddress.line2"]}
                    className="sm:col-span-2"
                  >
                    <Input
                      value={line2}
                      onChange={(e) => setLine2(e.target.value)}
                    />
                  </FormField>

                  <FormField
                    label="City"
                    required
                    error={fieldErrors["billingAddress.city"]}
                  >
                    <Input
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Mumbai"
                      className={inputErrorClass(
                        Boolean(fieldErrors["billingAddress.city"])
                      )}
                    />
                  </FormField>

                  <FormField
                    label="Billing State (Matches GSTIN Prefix)"
                    required
                    error={fieldErrors["billingAddress.stateCode"]}
                  >
                    <select
                      value={stateCode}
                      onChange={(e) => setStateCode(e.target.value)}
                      className={`flex h-10 w-full rounded-sm border border-[#E2E0D8] bg-white px-3 text-sm ${inputErrorClass(
                        Boolean(fieldErrors["billingAddress.stateCode"])
                      )}`}
                    >
                      {Object.entries(INDIAN_STATES).map(([code, name]) => (
                        <option key={code} value={code}>
                          {name} ({code})
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <FormField
                    label="6-Digit PIN Code"
                    required
                    error={fieldErrors["billingAddress.postalCode"]}
                  >
                    <Input
                      maxLength={6}
                      value={postalCode}
                      onChange={(e) =>
                        setPostalCode(e.target.value.replace(/\D/g, ""))
                      }
                      placeholder="400001"
                      className={`font-mono ${inputErrorClass(
                        Boolean(fieldErrors["billingAddress.postalCode"])
                      )}`}
                    />
                  </FormField>
                </div>
              </div>

              <div className="border-t border-[#E2E0D8] pt-4">
                <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shippingSameAsBilling}
                    onChange={(e) => setShippingSameAsBilling(e.target.checked)}
                    className="h-4 w-4 accent-[#1A1A1A]"
                  />
                  Warehouse delivery address is the same as billing address
                </label>

                {!shippingSameAsBilling && (
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField
                      label="Warehouse Street Address"
                      required
                      error={fieldErrors["shippingAddress.line1"]}
                      className="sm:col-span-2"
                    >
                      <Input
                        value={shipLine1}
                        onChange={(e) => setShipLine1(e.target.value)}
                        className={inputErrorClass(
                          Boolean(fieldErrors["shippingAddress.line1"])
                        )}
                      />
                    </FormField>
                    <FormField
                      label="Warehouse City"
                      required
                      error={fieldErrors["shippingAddress.city"]}
                    >
                      <Input
                        value={shipCity}
                        onChange={(e) => setShipCity(e.target.value)}
                        className={inputErrorClass(
                          Boolean(fieldErrors["shippingAddress.city"])
                        )}
                      />
                    </FormField>
                    <FormField
                      label="Warehouse State"
                      required
                      error={fieldErrors["shippingAddress.stateCode"]}
                    >
                      <select
                        value={shipStateCode}
                        onChange={(e) => setShipStateCode(e.target.value)}
                        className="flex h-10 w-full rounded-sm border border-[#E2E0D8] bg-white px-3 text-sm"
                      >
                        {Object.entries(INDIAN_STATES).map(([code, name]) => (
                          <option key={code} value={code}>
                            {name} ({code})
                          </option>
                        ))}
                      </select>
                    </FormField>
                    <FormField
                      label="6-Digit Warehouse PIN Code"
                      required
                      error={fieldErrors["shippingAddress.postalCode"]}
                    >
                      <Input
                        maxLength={6}
                        value={shipPostalCode}
                        onChange={(e) =>
                          setShipPostalCode(e.target.value.replace(/\D/g, ""))
                        }
                        className={`font-mono ${inputErrorClass(
                          Boolean(fieldErrors["shippingAddress.postalCode"])
                        )}`}
                      />
                    </FormField>
                  </div>
                )}
              </div>

              {error && (
                <p className="rounded-sm bg-[#C85A32]/10 px-3 py-2 text-xs font-semibold text-[#C85A32]">
                  {error}
                </p>
              )}

              <Button
                type="submit"
                size="lg"
                disabled={submitting}
                className="w-full sm:w-auto"
              >
                {submitting
                  ? "Submitting..."
                  : "Submit Wholesale GST Application"}
              </Button>
            </form>
          </div>
        )}
      </div>

      <Dialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!submitting) {
            setConfirmOpen(open);
            if (!open) setPendingPayload(null);
          }
        }}
      >
        <DialogContent>
          <DialogTitle>Confirm Wholesale Application</DialogTitle>
          <div className="mt-3 space-y-3 text-sm text-[#5C6460]">
            <p>
              Are you sure you want to submit this wholesale GST application for
              verification?
            </p>
            {pendingPayload && (
              <div className="rounded-sm border border-[#E2E0D8] bg-[#FAF9F6] p-3 text-xs space-y-1">
                <p>
                  <span className="text-[#5C6460]">Company: </span>
                  <strong className="text-[#1A1A1A]">
                    {String(pendingPayload.companyName ?? "")}
                  </strong>
                </p>
                <p>
                  <span className="text-[#5C6460]">GSTIN: </span>
                  <span className="font-mono font-semibold text-[#1A1A1A]">
                    {String(pendingPayload.gstin ?? "")}
                  </span>
                </p>
              </div>
            )}
          </div>
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => {
                setConfirmOpen(false);
                setPendingPayload(null);
              }}
            >
              No
            </Button>
            <Button
              type="button"
              variant="forest"
              disabled={submitting}
              onClick={() => void confirmAndSubmitApplication()}
            >
              {submitting ? "Submitting..." : "Yes, Submit Application"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </StorefrontShell>
  );
}
