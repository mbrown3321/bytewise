import clsx from "clsx";
import type { ComponentProps } from "react";

const VARIANTS = {
  primary: "bg-accent text-accent-foreground",
  quiet: "text-muted hover:text-foreground",
};

const SIZES = {
  // Toolbars and toasts.
  sm: "px-3 py-1 text-sm disabled:opacity-50",
  // Forms.
  md: "px-4 py-2 transition-opacity hover:opacity-90 disabled:opacity-60",
};

type ButtonProps = ComponentProps<"button"> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
};

/**
 * A button that doesn't submit forms unless `type` says so. Use `className`
 * only for layout (width, margins): it can't reliably override the styles here.
 */
export function Button({
  variant = "primary",
  size = "sm",
  type = "button",
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={clsx(
        "rounded-md font-medium",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
}
