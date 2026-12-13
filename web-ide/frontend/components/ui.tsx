import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/format";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "icon";

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-lime-glow text-ink-950 hover:bg-[#b8ef76] active:bg-[#97cf4c] shadow-[0_0_0_1px_rgba(168,224,95,0.25),0_8px_24px_-12px_rgba(168,224,95,0.55)]",
  secondary:
    "bg-ink-800 text-ink-100 border border-ink-650 hover:bg-ink-750 hover:border-ink-600",
  ghost:
    "bg-transparent text-ink-200 border border-transparent hover:bg-ink-800 hover:text-ink-100",
  danger:
    "bg-transparent text-red-glow border border-red-glow/30 hover:bg-red-glow/10 hover:border-red-glow/60",
};

const SIZES: Record<Size, string> = {
  sm: "h-7 px-2.5 text-[11px] gap-1.5",
  md: "h-9 px-3.5 text-xs gap-2",
  icon: "h-8 w-8 justify-center",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  busy?: boolean;
  children?: ReactNode;
}

export function Button({
  variant = "secondary",
  size = "md",
  busy = false,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || busy}
      className={cn(
        "inline-flex select-none items-center rounded-md font-medium transition-colors duration-150",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-glow/70",
        "disabled:cursor-not-allowed disabled:opacity-40",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
    >
      {busy ? <span className="ta-spinner" /> : null}
      {children}
    </button>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-ink-650 bg-ink-900 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-ink-300">
      {children}
    </kbd>
  );
}

export function Chip({
  tone = "neutral",
  children,
  title,
}: {
  tone?: "neutral" | "ok" | "warn" | "bad";
  children: ReactNode;
  title?: string;
}) {
  const tones = {
    neutral: "border-ink-650 bg-ink-850 text-ink-300",
    ok: "border-lime-glow/25 bg-lime-glow/10 text-lime-glow",
    warn: "border-amber-glow/25 bg-amber-glow/10 text-amber-glow",
    bad: "border-red-glow/30 bg-red-glow/10 text-red-glow",
  } as const;
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full border px-2 font-mono text-[10px] tracking-wide",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Dot({ tone = "ok" }: { tone?: "ok" | "warn" | "bad" | "idle" }) {
  const tones = {
    ok: "bg-lime-glow shadow-[0_0_6px_rgba(168,224,95,0.8)]",
    warn: "bg-amber-glow shadow-[0_0_6px_rgba(232,180,92,0.7)]",
    bad: "bg-red-glow shadow-[0_0_6px_rgba(226,112,95,0.7)]",
    idle: "bg-ink-500",
  } as const;
  return <span className={cn("h-1.5 w-1.5 rounded-full", tones[tone])} />;
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <span className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-ink-400">
      {children}
    </span>
  );
}

export function Spinner() {
  return <span className="ta-spinner" />;
}
