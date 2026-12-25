"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { extractZodFieldErrors, policyUpdateSchema } from "@/lib/core/schemas";
import { AdminShell } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/button";
import { FormField, inputErrorClass } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

interface PolicyItem {
  slug: string;
  title: string;
  content: string;
  updatedAt: string;
}

export default function AdminPoliciesPage() {
  const [policies, setPolicies] = useState<PolicyItem[]>([]);
  const [savedSlug, setSavedSlug] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, Record<string, string>>>(
    {}
  );

  useEffect(() => {
    fetch("/api/v1/admin/policies")
      .then((r) => r.json())
      .then((d: { policies?: PolicyItem[] }) => setPolicies(d.policies ?? []));
  }, []);

  async function handleSave(p: PolicyItem) {
    setErrors((prev) => {
      const copy = { ...prev };
      delete copy[p.slug];
      return copy;
    });

    const parsed = policyUpdateSchema.safeParse({
      title: p.title,
      content: p.content,
    });

    if (!parsed.success) {
      const { fieldErrors } = extractZodFieldErrors(parsed.error);
      setErrors((prev) => ({ ...prev, [p.slug]: fieldErrors }));
      return;
    }

    const res = await fetch(`/api/v1/admin/policies/${p.slug}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
    });
    if (res.ok) {
      setSavedSlug(p.slug);
      setTimeout(() => setSavedSlug(null), 2500);
    }
  }

  return (
    <AdminShell
      title="Editable Footer Policy Pages"
      subtitle="Update Terms, Privacy, Shipping, and Returns content directly without code deploys."
    >
      <div className="space-y-6">
        {policies.map((p) => {
          const slugErr = errors[p.slug] ?? {};
          return (
            <div
              key={p.slug}
              className="rounded-sm border border-[#E2E0D8] bg-white p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold uppercase text-[#2B4C3F]">
                  /policies/{p.slug}
                </span>
                <Link
                  href={`/policies/${p.slug}`}
                  className="text-xs font-semibold underline"
                >
                  Preview Live Page →
                </Link>
              </div>
              <FormField label="Policy Title" required error={slugErr.title}>
                <Input
                  value={p.title}
                  onChange={(e) =>
                    setPolicies((prev) =>
                      prev.map((item) =>
                        item.slug === p.slug
                          ? { ...item, title: e.target.value }
                          : item
                      )
                    )
                  }
                  className={inputErrorClass(Boolean(slugErr.title))}
                />
              </FormField>
              <FormField
                label="Policy Content (min 30 chars)"
                required
                error={slugErr.content}
              >
                <Textarea
                  value={p.content}
                  onChange={(e) =>
                    setPolicies((prev) =>
                      prev.map((item) =>
                        item.slug === p.slug
                          ? { ...item, content: e.target.value }
                          : item
                      )
                    )
                  }
                  className={`min-h-[160px] font-mono text-xs ${inputErrorClass(
                    Boolean(slugErr.content)
                  )}`}
                />
              </FormField>
              <div className="flex items-center gap-3">
                <Button size="sm" onClick={() => void handleSave(p)}>
                  Save {p.title}
                </Button>
                {savedSlug === p.slug && (
                  <span className="text-xs font-semibold text-[#2B4C3F]">
                    Saved!
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </AdminShell>
  );
}
