"use client";

import React, { Suspense, useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, X } from "lucide-react";
import {
  extractZodFieldErrors,
  loginSchema,
  registerSchema,
} from "@/lib/core/schemas";
import { useCart } from "@/components/providers";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField, inputErrorClass } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/";
  const { refreshCart } = useCart();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showDemoAccounts, setShowDemoAccounts] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === "m"
      ) {
        e.preventDefault();
        setShowDemoAccounts((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const passwordCriteria = [
    {
      label: "At least 8 characters",
      met: password.length >= 8 && password.length <= 128,
    },
    {
      label: "One uppercase letter (A–Z)",
      met: /[A-Z]/.test(password),
    },
    {
      label: "One lowercase letter (a–z)",
      met: /[a-z]/.test(password),
    },
    {
      label: "One number (0–9)",
      met: /\d/.test(password),
    },
    {
      label: "No spaces",
      met: password.length > 0 && !/\s/.test(password),
    },
  ];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    if (mode === "register") {
      const parsed = registerSchema.safeParse({
        name,
        email,
        password,
        phone: phone || undefined,
      });
      if (!parsed.success) {
        const { message, fieldErrors: fe } = extractZodFieldErrors(
          parsed.error
        );
        setFieldErrors(fe);
        setError(message);
        return;
      }
    } else {
      const parsed = loginSchema.safeParse({ email, password });
      if (!parsed.success) {
        const { message, fieldErrors: fe } = extractZodFieldErrors(
          parsed.error
        );
        setFieldErrors(fe);
        setError(message);
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === "register") {
        const res = await fetch("/api/v1/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            email,
            password,
            phone: phone || undefined,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          fieldErrors?: Record<string, string>;
        };
        if (!res.ok) {
          if (data.fieldErrors) setFieldErrors(data.fieldErrors);
          setError(data.error || "Registration failed");
          setSubmitting(false);
          return;
        }
      }

      const signInRes = await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      });

      if (signInRes?.error) {
        setError("Invalid email or password");
        setSubmitting(false);
        return;
      }

      void refreshCart();
      router.push(callbackUrl);
      router.refresh();
    } catch {
      setError("Network error occurred");
      setSubmitting(false);
    }
  }

  function fillDemo(demoEmail: string, demoPassword: string) {
    setMode("login");
    setEmail(demoEmail);
    setPassword(demoPassword);
    setFieldErrors({});
    setError(null);
  }

  return (
    <div className="mx-auto max-w-md px-4 py-8 sm:py-14 sm:px-6">
      <div className="rounded-sm border border-[#E2E0D8] bg-white p-5 sm:p-8 shadow-sm">
        <div className="flex gap-2 border-b border-[#E2E0D8] pb-4">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
              setFieldErrors({});
            }}
            className={`flex-1 py-2 text-sm font-bold rounded-sm cursor-pointer ${
              mode === "login"
                ? "bg-[#1A1A1A] text-[#FAF9F6]"
                : "text-[#5C6460] hover:bg-[#F3F1EA]"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
              setFieldErrors({});
            }}
            className={`flex-1 py-2 text-sm font-bold rounded-sm cursor-pointer ${
              mode === "register"
                ? "bg-[#1A1A1A] text-[#FAF9F6]"
                : "text-[#5C6460] hover:bg-[#F3F1EA]"
            }`}
          >
            Sign Up
          </button>
        </div>

        <p className="mt-4 text-[11px] text-[#5C6460]">
          Fields marked <span className="text-[#C85A32] font-bold">*</span> are
          strictly required.
        </p>

        <form noValidate onSubmit={handleSubmit} className="mt-4 space-y-4">
          {mode === "register" && (
            <>
              <FormField label="Full Name" required error={fieldErrors.name}>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Maya Kulkarni"
                  className={inputErrorClass(Boolean(fieldErrors.name))}
                />
              </FormField>
              <FormField
                label="10-Digit Mobile Number"
                error={fieldErrors.phone}
                hint="Optional; must be a valid 10-digit Indian mobile (starts with 6–9)"
              >
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9811144556"
                  className={inputErrorClass(Boolean(fieldErrors.phone))}
                />
              </FormField>
            </>
          )}

          <FormField label="Email Address" required error={fieldErrors.email}>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.in"
              className={inputErrorClass(Boolean(fieldErrors.email))}
            />
          </FormField>

          <FormField
            label="Password"
            required
            error={fieldErrors.password}
          >
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                mode === "register"
                  ? "e.g. SecurePass12"
                  : "Enter your password"
              }
              className={inputErrorClass(Boolean(fieldErrors.password))}
            />
            {mode === "register" && (
              <ul className="mt-2 space-y-1">
                {passwordCriteria.map((rule) => (
                  <li
                    key={rule.label}
                    className={`flex items-center gap-1.5 text-xs font-medium ${
                      rule.met ? "text-emerald-600" : "text-red-600"
                    }`}
                  >
                    {rule.met ? (
                      <Check className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <X className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{rule.label}</span>
                  </li>
                ))}
              </ul>
            )}
          </FormField>

          {error && (
            <p className="rounded-sm bg-[#C85A32]/10 px-3 py-2 text-xs font-semibold text-[#C85A32]">
              {error}
            </p>
          )}

          <Button
            type="submit"
            className="w-full"
            size="lg"
            disabled={submitting}
          >
            {submitting
              ? "Authenticating..."
              : mode === "login"
                ? "Sign In"
                : "Sign Up"}
          </Button>
        </form>

        {showDemoAccounts && (
          <div className="mt-7 border-t border-[#E2E0D8] pt-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5C6460]">
              IBF Demo Accounts (One-Click Fill)
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => fillDemo("maya.b2c@ibf.in", "Buyer@1234")}
                className="flex items-center justify-between gap-2 rounded-sm border border-[#E2E0D8] px-3 py-2 text-left text-xs hover:bg-[#F3F1EA] cursor-pointer"
              >
                <span className="min-w-0 truncate">
                  <strong>B2C Buyer</strong> • maya.b2c@ibf.in
                </span>
                <Badge variant="stone" className="shrink-0">Retail</Badge>
              </button>
              <button
                type="button"
                onClick={() =>
                  fillDemo("procurement@sapphirehospitality.in", "Business@1234")
                }
                className="flex items-center justify-between gap-2 rounded-sm border border-[#E2E0D8] px-3 py-2 text-left text-xs hover:bg-[#F3F1EA] cursor-pointer"
              >
                <span className="min-w-0 truncate">
                  <strong>B2B Approved</strong> • procurement@sapphire...
                </span>
                <Badge variant="forest" className="shrink-0">Wholesale</Badge>
              </button>
              <button
                type="button"
                onClick={() => fillDemo("admin@ibf.in", "Admin@1234")}
                className="flex items-center justify-between gap-2 rounded-sm border border-[#E2E0D8] px-3 py-2 text-left text-xs hover:bg-[#F3F1EA] cursor-pointer"
              >
                <span className="min-w-0 truncate">
                  <strong>IBF Admin</strong> • admin@ibf.in
                </span>
                <Badge variant="terracotta" className="shrink-0">Admin</Badge>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <StorefrontShell>
      <Suspense
        fallback={<div className="p-12 text-center text-sm">Loading...</div>}
      >
        <LoginFormInner />
      </Suspense>
    </StorefrontShell>
  );
}
