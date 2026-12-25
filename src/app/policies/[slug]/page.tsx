import React from "react";
import { notFound } from "next/navigation";
import { getCachedPolicyBySlug } from "@/lib/server/catalog-cache";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";

export const dynamic = "force-dynamic";

export default async function PolicyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const policy = await getCachedPolicyBySlug(slug);

  if (!policy) {
    notFound();
  }

  return (
    <StorefrontShell>
      <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12 sm:px-6 lg:px-8">
        <p className="text-xs font-bold uppercase tracking-widest text-[#2B4C3F]">
          Store Compliance &amp; Policy
        </p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-[#1A1A1A]">
          {policy.title}
        </h1>
        <p className="mt-1 font-mono text-xs text-[#5C6460]">
          Last updated:{" "}
          {new Date(policy.updatedAt).toLocaleDateString("en-IN", {
            dateStyle: "medium",
          })}
        </p>

        <div className="mt-6 sm:mt-8 space-y-4 rounded-sm border border-[#E2E0D8] bg-white p-5 sm:p-8 text-sm leading-relaxed text-[#1A1A1A] whitespace-pre-wrap break-words">
          {policy.content}
        </div>
      </div>
    </StorefrontShell>
  );
}
