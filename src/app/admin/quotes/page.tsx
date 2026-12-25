"use client";

import React, { useCallback, useEffect, useState } from "react";
import { formatPaiseStrict } from "@/lib/core/format";
import { AdminShell } from "@/components/admin/AdminShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { inputErrorClass } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";

interface AdminQuote {
  id: string;
  companyName: string;
  contactEmail: string;
  contactPhone: string | null;
  requestedQty: number;
  targetPricePaise: number | null;
  notes: string | null;
  status: "OPEN" | "RESPONDED" | "CLOSED";
  adminResponse: string | null;
  createdAt: string;
  product: { id: string; title: string; slug: string };
}

export default function AdminQuotesPage() {
  const [quotes, setQuotes] = useState<AdminQuote[]>([]);
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [statuses, setStatuses] = useState<
    Record<string, AdminQuote["status"]>
  >({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [savedId, setSavedId] = useState<string | null>(null);

  const loadQuotes = useCallback(async () => {
    const res = await fetch("/api/v1/admin/quotes", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { quotes: AdminQuote[] };
      setQuotes(data.quotes);
      const rMap: Record<string, string> = {};
      const sMap: Record<string, AdminQuote["status"]> = {};
      for (const q of data.quotes) {
        rMap[q.id] = q.adminResponse || "";
        sMap[q.id] = q.status;
      }
      setResponses(rMap);
      setStatuses(sMap);
    }
  }, []);

  useEffect(() => {
    void loadQuotes();
  }, [loadQuotes]);

  async function saveQuote(id: string) {
    const status = statuses[id] || "RESPONDED";
    const text = (responses[id] ?? "").trim();
    setRowErrors((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });

    if (status === "RESPONDED" && text.length < 5) {
      setRowErrors((prev) => ({
        ...prev,
        [id]: "Please enter commercial quote response notes (min 5 chars) when marking RESPONDED.",
      }));
      return;
    }

    const res = await fetch(`/api/v1/admin/quotes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        adminResponse: text,
      }),
    });
    if (res.ok) {
      setSavedId(id);
      setTimeout(() => setSavedId(null), 2000);
      await loadQuotes();
    }
  }

  return (
    <AdminShell
      title="Bulk Quote Inquiries"
      subtitle="Review custom B2B volume requests for 20L drums & recurring liquid supply."
    >
      <div className="space-y-4">
        {quotes.length === 0 ? (
          <div className="rounded-sm border border-[#E2E0D8] bg-white p-8 text-center text-sm text-[#5C6460]">
            No quote inquiries yet.
          </div>
        ) : (
          quotes.map((q) => (
            <div
              key={q.id}
              className="rounded-sm border border-[#E2E0D8] bg-white p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#1A1A1A]">
                    {q.companyName} — {q.product.title}
                  </h3>
                  <p className="text-xs text-[#5C6460]">
                    {q.contactEmail}{" "}
                    {q.contactPhone ? `• ${q.contactPhone}` : ""} • Requested:{" "}
                    <strong className="font-mono">{q.requestedQty} packs</strong>
                    {q.targetPricePaise && (
                      <span className="ml-2 font-mono">
                        Target: {formatPaiseStrict(q.targetPricePaise)}/pack
                      </span>
                    )}
                  </p>
                </div>
                <Badge
                  variant={
                    q.status === "OPEN"
                      ? "terracotta"
                      : q.status === "RESPONDED"
                        ? "forest"
                        : "stone"
                  }
                >
                  {q.status}
                </Badge>
              </div>
              {q.notes && (
                <p className="rounded-sm bg-[#F3F1EA] p-3 text-xs text-[#1A1A1A]">
                  {q.notes}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <select
                  value={statuses[q.id] || q.status}
                  onChange={(e) =>
                    setStatuses((prev) => ({
                      ...prev,
                      [q.id]: e.target.value as AdminQuote["status"],
                    }))
                  }
                  className="h-9 rounded-sm border border-[#E2E0D8] bg-white px-2.5 text-xs font-semibold"
                >
                  <option value="OPEN">OPEN</option>
                  <option value="RESPONDED">RESPONDED</option>
                  <option value="CLOSED">CLOSED</option>
                </select>
                <Input
                  value={responses[q.id] ?? ""}
                  onChange={(e) =>
                    setResponses((prev) => ({
                      ...prev,
                      [q.id]: e.target.value,
                    }))
                  }
                  placeholder="Enter commercial quote response or freight terms..."
                  className={`h-9 flex-1 min-w-[260px] text-xs ${inputErrorClass(
                    Boolean(rowErrors[q.id])
                  )}`}
                />
                <Button size="sm" onClick={() => void saveQuote(q.id)}>
                  Save Response
                </Button>
                {savedId === q.id && (
                  <span className="text-xs font-semibold text-[#2B4C3F]">
                    Saved!
                  </span>
                )}
              </div>
              {rowErrors[q.id] && (
                <p className="text-xs font-semibold text-[#C85A32]">
                  {rowErrors[q.id]}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </AdminShell>
  );
}
