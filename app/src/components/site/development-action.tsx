"use client";

import type { ReactNode } from "react";

export function DevelopmentAction({
  feature,
  label,
  className,
  children,
}: {
  feature: string;
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      title={`${feature}（开发中）`}
      onClick={() => window.alert(`${feature}开发中`)}
    >
      {children}
    </button>
  );
}
