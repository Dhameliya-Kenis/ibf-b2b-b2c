"use client";

import React from "react";
import { cn } from "@/lib/utils";

export function inputErrorClass(hasError: boolean): string {
  return hasError
    ? "border-[#C85A32] bg-[#C85A32]/[0.03] ring-1 ring-[#C85A32] focus:ring-[#C85A32]"
    : "";
}

export function FormField({
  label,
  required = false,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1", className)}>
      <label className="flex items-center gap-1 text-xs font-semibold text-[#1A1A1A]">
        <span>{label}</span>
        {required && (
          <span className="text-[#C85A32] font-bold" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] font-semibold text-[#C85A32]" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[11px] text-[#5C6460]">{hint}</p>
      ) : null}
    </div>
  );
}
