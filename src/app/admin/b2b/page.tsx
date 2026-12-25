"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface B2BAccount {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  b2bStatus: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
  b2bProfile: {
    companyName: string;
    gstin: string;
    stateCode: string;
    contactName: string;
    contactPhone: string;
    reviewNotes: string | null;
  } | null;
  addresses: Array<{
    id: string;
    type: string;
    line1: string;
    city: string;
    stateName: string;
    postalCode: string;
  }>;
}

export default function AdminB2BQueuePage() {
  const [accounts, setAccounts] = useState<B2BAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/b2b", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { accounts: B2BAccount[] };
        setAccounts(data.accounts);
      } else {
        setError("Failed to load B2B accounts.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  async function decide(userId: string, status: "APPROVED" | "REJECTED") {
    const res = await fetch(`/api/v1/admin/b2b/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        reviewNotes:
          status === "APPROVED"
            ? "GSTIN verified by IBF admin console."
            : "Unable to verify GST registration details.",
      }),
    });
    if (!res.ok) {
      setError("Failed to update B2B approval status.");
      return;
    }
    await loadAccounts();
  }

  return (
    <AdminShell
      title="B2B Wholesale Approval Queue"
      subtitle="Verify company GSTIN credentials and activate IBF wholesale tier pricing & MOQ ordering."
    >
      {error && (
        <div className="mb-4 rounded-sm bg-[#C85A32]/10 p-3 text-xs font-semibold text-[#C85A32]">
          {error}
        </div>
      )}
      <div className="space-y-4">
        {loading ? (
          <p className="text-sm text-[#5C6460]">Loading B2B accounts...</p>
        ) : accounts.length === 0 ? (
          <div className="rounded-sm border border-[#E2E0D8] bg-white p-8 text-center text-sm text-[#5C6460]">
            No B2B applications found.
          </div>
        ) : (
          accounts.map((acc) => (
            <div
              key={acc.id}
              className="flex flex-col justify-between gap-4 rounded-sm border border-[#E2E0D8] bg-white p-5 sm:flex-row sm:items-center"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <h3 className="text-base font-bold text-[#1A1A1A]">
                    {acc.b2bProfile?.companyName || acc.name}
                  </h3>
                  <Badge
                    variant={
                      acc.b2bStatus === "APPROVED"
                        ? "forest"
                        : acc.b2bStatus === "PENDING"
                          ? "terracotta"
                          : "stone"
                    }
                  >
                    {acc.b2bStatus}
                  </Badge>
                </div>
                <p className="font-mono text-xs text-[#2B4C3F] font-semibold">
                  GSTIN: {acc.b2bProfile?.gstin || "N/A"} • State Code:{" "}
                  {acc.b2bProfile?.stateCode || "—"}
                </p>
                <p className="text-xs text-[#5C6460]">
                  Contact: {acc.b2bProfile?.contactName || acc.name} ({acc.email}
                  {acc.b2bProfile?.contactPhone
                    ? ` • ${acc.b2bProfile.contactPhone}`
                    : ""}
                  )
                </p>
                {acc.addresses[0] && (
                  <p className="text-xs text-[#5C6460]">
                    Address: {acc.addresses[0].line1}, {acc.addresses[0].city},{" "}
                    {acc.addresses[0].stateName} - {acc.addresses[0].postalCode}
                  </p>
                )}
              </div>

              <div className="flex gap-2">
                {acc.b2bStatus !== "APPROVED" && (
                  <Button
                    size="sm"
                    variant="forest"
                    onClick={() => void decide(acc.id, "APPROVED")}
                    className="gap-1.5"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve Wholesale
                  </Button>
                )}
                {acc.b2bStatus !== "REJECTED" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void decide(acc.id, "REJECTED")}
                    className="gap-1.5 text-[#C85A32]"
                  >
                    <XCircle className="h-4 w-4" />
                    Reject
                  </Button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </AdminShell>
  );
}
