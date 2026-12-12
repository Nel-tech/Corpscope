import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger";
  children: ReactNode;
};

export function Button({ variant = "primary", className = "", children, ...props }: ButtonProps) {
  const variants = {
    primary: "bg-primary text-white hover:bg-[#084B30]",
    secondary: "border border-border bg-surface text-ink hover:bg-[#F1EEE6]",
    danger: "bg-danger text-white hover:bg-[#8F1C13]",
  };

  return (
    <button
      className={`inline-flex min-h-11 items-center justify-center rounded-[10px] px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
