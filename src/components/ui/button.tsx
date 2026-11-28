import Link from "next/link";
import { cn } from "@/lib/utils";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "accent";
type Size = "sm" | "md" | "lg" | "icon";

const base = "inline-flex items-center justify-center gap-1.5 font-medium whitespace-nowrap transition-[background,color,border-color,box-shadow,transform] duration-150 disabled:opacity-50 disabled:pointer-events-none active:translate-y-px select-none";
const variants: Record<Variant, string> = {
  primary: "bg-ink text-white hover:bg-black shadow-[0_1px_0_rgb(255_255_255/0.08)_inset,0_1px_2px_rgb(0_0_0/0.2)]",
  accent: "bg-accent text-white hover:bg-accent-2",
  secondary: "bg-white text-ink border border-line hover:border-[#d4d3ce] hover:bg-[#fcfcfb] shadow-[0_1px_2px_rgb(0_0_0/0.04)]",
  ghost: "text-ink-2 hover:bg-hover hover:text-ink",
  danger: "bg-white text-danger border border-line hover:bg-danger-soft hover:border-[#f3c3be]",
};
const sizes: Record<Size, string> = {
  sm: "h-7.5 px-2.5 text-[12.5px] rounded-[8px]",
  md: "h-9 px-3.5 text-[13.5px] rounded-[9px]",
  lg: "h-11 px-5 text-[14.5px] rounded-[10px]",
  icon: "h-8 w-8 rounded-[8px] text-[13px]",
};

export function buttonClass(variant: Variant = "secondary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

export function Button({ variant = "secondary", size = "md", className, ...props }: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button type={props.type ?? "button"} className={buttonClass(variant, size, className)} {...props} />;
}

export function LinkButton({ variant = "secondary", size = "md", className, href, children, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string; variant?: Variant; size?: Size; children: ReactNode }) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...props}>
      {children}
    </Link>
  );
}
