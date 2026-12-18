import clsx from "clsx";
import { SAFETY } from "@/lib/recipes/safety";
import type { Safety } from "@/lib/recipes/schema";

/** A recipe's safety level. `detailed` adds what the level means. */
export function SafetyBadge({
  safety,
  detailed = false,
}: {
  safety: Safety;
  detailed?: boolean;
}) {
  const { label, description, tone } = SAFETY[safety];
  return (
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
      <span
        className={clsx(
          "rounded-full px-2.5 py-0.5 font-medium whitespace-nowrap",
          tone,
        )}
      >
        {label}
      </span>
      {detailed && <span className="text-muted">{description}</span>}
    </p>
  );
}
