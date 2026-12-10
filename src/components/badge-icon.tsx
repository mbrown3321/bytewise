import clsx from "clsx";

/**
 * A badge's emoji: on a tinted circle when earned, a grey silhouette when
 * locked. The circle stays light in dark mode, since some emoji (👣, 🎓) are
 * dark.
 */
export function BadgeIcon({
  icon,
  locked = false,
}: {
  icon: string;
  locked?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={clsx(
        "grid size-12 shrink-0 place-items-center rounded-full text-2xl",
        locked
          ? // Black, then inverted in dark mode, leaves only the shape.
            "opacity-25 brightness-0 dark:invert"
          : "bg-accent-soft dark:bg-accent",
      )}
    >
      {icon}
    </span>
  );
}
