import type { ButtonHTMLAttributes } from "react";

export function TagChip({ selected = false, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`min-h-11 rounded-full border px-3 text-sm font-bold ${
        selected
          ? "border-primary bg-[#EEF5F1] text-primary"
          : "border-border bg-surface text-ink hover:border-[#BDB5A6]"
      } ${className}`}
      {...props}
    />
  );
}
