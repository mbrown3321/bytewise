import { count } from "@/lib/count";
import type {
  EarnedBadge,
  PublicActivity,
  PublicProfile,
} from "@/lib/profile/queries";
import { ActivityHeatmap } from "./activity-heatmap";
import { BadgeShowcase } from "./badge-showcase";

const joinedFormat = new Intl.DateTimeFormat("en", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const numberFormat = new Intl.NumberFormat("en");

export function ProfileCard({
  profile,
  activity,
  badges,
}: {
  profile: PublicProfile;
  activity: PublicActivity;
  badges: EarnedBadge[];
}) {
  const name = profile.display_name ?? profile.username;
  const stats = [
    ["XP", numberFormat.format(profile.xp)],
    ["Current streak", count(activity.current_streak, "day")],
    ["Longest streak", count(activity.longest_streak, "day")],
  ];
  return (
    <article className="space-y-8">
      <header className="flex items-center gap-4">
        {profile.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- any https host
          <img
            src={profile.avatar_url}
            alt=""
            width={64}
            height={64}
            className="size-16 rounded-full object-cover"
          />
        ) : (
          <span
            aria-hidden
            className="grid size-16 place-items-center rounded-full bg-accent-soft text-2xl font-semibold text-accent"
          >
            {name[0].toUpperCase()}
          </span>
        )}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
          <p className="text-muted">
            @{profile.username} · Joined{" "}
            {joinedFormat.format(new Date(profile.created_at))}
          </p>
        </div>
      </header>
      <section aria-labelledby="stats-heading" className="space-y-3">
        <h2 id="stats-heading" className="text-lg font-semibold">
          Stats
        </h2>
        <dl className="grid grid-cols-3 gap-3">
          {stats.map(([label, value]) => (
            <div key={label} className="rounded-md border border-border p-3">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="text-xl font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <BadgeShowcase earned={badges} />
      <ActivityHeatmap today={activity.today} xpByDay={activity.xp_by_day} />
    </article>
  );
}
