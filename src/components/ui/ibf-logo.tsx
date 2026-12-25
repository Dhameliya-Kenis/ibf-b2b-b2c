import React from "react";

export function IbfCrestSvg({
  className = "h-6 w-10",
  color = "currentColor",
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg
      viewBox="0 0 80 42"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Outer semi-circular crest arc */}
      <path
        d="M6 39 C6 17, 74 17, 74 39"
        stroke={color}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      {/* Center tall botanical leaf */}
      <path
        d="M40 8 C45 16, 46 26, 40 35 C34 26, 35 16, 40 8 Z"
        fill={color}
      />
      {/* Left angled leaf */}
      <path
        d="M20 20 C27 21, 33 27, 36 35 C27 34, 21 29, 20 20 Z"
        fill={color}
      />
      {/* Right angled leaf */}
      <path
        d="M60 20 C53 21, 47 27, 44 35 C53 34, 59 29, 60 20 Z"
        fill={color}
      />
    </svg>
  );
}

export function IbfLogo({
  tone = "dark",
  subtitle,
  compact = false,
}: {
  tone?: "dark" | "light";
  subtitle?: string;
  compact?: boolean;
}) {
  const accentColor = tone === "dark" ? "#D93855" : "#F05A73";
  const textColor = tone === "dark" ? "text-[#1A1A1A]" : "text-[#FAF9F6]";
  const subColor =
    tone === "dark" ? "text-[#5C6460]" : "text-[#FAF9F6]/70";
  const ruleColor =
    tone === "dark" ? "bg-[#D93855]" : "bg-[#F05A73]";

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span className="inline-flex flex-col items-center leading-none">
        <IbfCrestSvg
          className={compact ? "h-4 w-8" : "h-5 w-10"}
          color={accentColor}
        />
        <span
          className={`-mt-0.5 font-serif font-extrabold tracking-tight ${
            compact ? "text-base" : "text-lg"
          } ${textColor}`}
        >
          IBF
          <sup className="ml-0.5 text-[9px] font-sans font-bold text-[#D93855]">
            ®
          </sup>
        </span>
      </span>
      <span className="hidden sm:inline-flex flex-col leading-tight">
        <span className={`h-[1.5px] w-full ${ruleColor} mb-1 opacity-75`} />
        <span className={`text-[11px] font-bold tracking-wide ${subColor}`}>
          {subtitle ?? "Ilentine Beltin Filtec"}
        </span>
      </span>
    </span>
  );
}
