"use client";

import React, { useState } from "react";
import { MapPin, Plus } from "lucide-react";
import { INDIAN_STATES } from "@/lib/core/format";
import { addressSchema, extractZodFieldErrors } from "@/lib/core/schemas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField, inputErrorClass } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";

export interface AccountAddress {
  id: string;
  label: string;
  type: string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  stateName: string;
  stateCode: string;
  postalCode: string;
}

export function AccountAddressesClient({
  initialAddresses,
}: {
  initialAddresses: AccountAddress[];
}) {
  const [addresses, setAddresses] = useState(initialAddresses);
  const [showForm, setShowForm] = useState(false);

  const [label, setLabel] = useState("");
  const [type, setType] = useState<"SHIPPING" | "BILLING">("SHIPPING");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [city, setCity] = useState("");
  const [stateCode, setStateCode] = useState("27");
  const [postalCode, setPostalCode] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSaveAddress(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const parsed = addressSchema.safeParse({
      label,
      type,
      fullName,
      phone,
      line1,
      city,
      stateCode,
      postalCode,
      country: "India",
      isDefault: false,
    });

    if (!parsed.success) {
      const { message, fieldErrors: fe } = extractZodFieldErrors(parsed.error);
      setFieldErrors(fe);
      setError(message);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/v1/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = (await res.json()) as {
        address?: AccountAddress;
        error?: string;
        fieldErrors?: Record<string, string>;
      };
      if (!res.ok || !data.address) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        setError(data.error || "Failed to save address");
        return;
      }
      setAddresses((prev) => [data.address!, ...prev]);
      setShowForm(false);
      setLabel("");
      setFullName("");
      setPhone("");
      setLine1("");
      setCity("");
      setPostalCode("");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg sm:text-xl font-bold text-[#1A1A1A]">
          <MapPin className="h-5 w-5 shrink-0 text-[#2B4C3F]" />
          Saved Delivery &amp; Billing Addresses
        </h2>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setShowForm((s) => !s)}
          className="gap-1.5"
        >
          <Plus className="h-3.5 w-3.5" />
          {showForm ? "Cancel" : "Add Address"}
        </Button>
      </div>

      {showForm && (
        <form
          noValidate
          onSubmit={handleSaveAddress}
          className="rounded-sm border border-[#E2E0D8] bg-white p-5 space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField label="Label" required error={fieldErrors.label}>
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Warehouse 2"
                className={inputErrorClass(Boolean(fieldErrors.label))}
              />
            </FormField>
            <FormField label="Address Type" required>
              <select
                value={type}
                onChange={(e) =>
                  setType(e.target.value as "SHIPPING" | "BILLING")
                }
                className="flex h-10 w-full rounded-sm border border-[#E2E0D8] bg-white px-3 text-sm"
              >
                <option value="SHIPPING">SHIPPING</option>
                <option value="BILLING">BILLING</option>
              </select>
            </FormField>
            <FormField
              label="Recipient Full Name"
              required
              error={fieldErrors.fullName}
            >
              <Input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Rohan Verma"
                className={inputErrorClass(Boolean(fieldErrors.fullName))}
              />
            </FormField>
            <FormField
              label="10-Digit Mobile"
              required
              error={fieldErrors.phone}
            >
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876522334"
                className={inputErrorClass(Boolean(fieldErrors.phone))}
              />
            </FormField>
            <FormField
              label="Street Address"
              required
              error={fieldErrors.line1}
              className="sm:col-span-2"
            >
              <Input
                value={line1}
                onChange={(e) => setLine1(e.target.value)}
                placeholder="Plot 4, Industrial Area"
                className={inputErrorClass(Boolean(fieldErrors.line1))}
              />
            </FormField>
            <FormField label="City" required error={fieldErrors.city}>
              <Input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Pune"
                className={inputErrorClass(Boolean(fieldErrors.city))}
              />
            </FormField>
            <FormField label="State" required error={fieldErrors.stateCode}>
              <select
                value={stateCode}
                onChange={(e) => setStateCode(e.target.value)}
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
              label="6-Digit PIN Code"
              required
              error={fieldErrors.postalCode}
            >
              <Input
                maxLength={6}
                value={postalCode}
                onChange={(e) =>
                  setPostalCode(e.target.value.replace(/\D/g, ""))
                }
                placeholder="411001"
                className={`font-mono ${inputErrorClass(
                  Boolean(fieldErrors.postalCode)
                )}`}
              />
            </FormField>
          </div>
          {error && (
            <p className="rounded-sm bg-[#C85A32]/10 px-3 py-2 text-xs font-semibold text-[#C85A32]">
              {error}
            </p>
          )}
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? "Saving..." : "Save Address"}
          </Button>
        </form>
      )}

      {addresses.length === 0 ? (
        <div className="rounded-sm border border-[#E2E0D8] bg-white p-5 text-sm text-[#5C6460]">
          No saved addresses yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className="rounded-sm border border-[#E2E0D8] bg-white p-4 text-xs space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-sm text-[#1A1A1A]">
                  {addr.label}
                </span>
                <Badge variant="stone">{addr.type}</Badge>
              </div>
              <p className="font-semibold text-[#1A1A1A]">{addr.fullName}</p>
              <p className="text-[#5C6460]">
                {addr.line1}, {addr.city}, {addr.stateName} ({addr.stateCode}) -{" "}
                {addr.postalCode}
              </p>
              <p className="font-mono text-[#5C6460]">{addr.phone}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
