import clsx from "clsx";
import { BADGES } from "@/achievements/badges";
import { BadgeIcon } from "@/components/badge-icon";
import { formatDay } from "@/lib/format-day";
import type { EarnedBadge } from "@/lib/profile/queries";

/** Every badge: earned ones with their date, the rest as grey silhouettes. */
export function BadgeShowcase({ earned }: { earned: EarnedBadge[] }) {
  const earnedOn = new Map(
    earned.map((badge) => [badge.achievement_id, badge.earned_on]),
  );
  return (
    <section aria-labelledby="badges-heading" className="space-y-3">
      <h2 id="badges-heading" className="text-lg font-semibold">
        Badges
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {BADGES.map((badge) => {
          const date = earnedOn.get(badge.id);
          return (
            <li
              key={badge.id}
              className={clsx(
                "flex items-center gap-3 rounded-md border border-border p-3",
                date ? "bg-surface" : "border-dashed",
              )}
            >
              <BadgeIcon icon={badge.icon} locked={!date} />
              <div>
                <h3 className={clsx("font-medium", !date && "text-muted")}>
                  {badge.title}{" "}
                  {!date && <span className="sr-only">(locked)</span>}
                </h3>
                <p className="text-sm text-muted">{badge.description}</p>
                {date && (
                  <p className="text-sm text-muted">
                    Earned <time dateTime={date}>{formatDay(date)}</time>
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
