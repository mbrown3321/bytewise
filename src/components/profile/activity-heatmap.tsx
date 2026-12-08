import { count } from "@/lib/count";
import { buildHeatmap, HEATMAP_WEEKS, type XpByDay } from "@/lib/streaks/heatmap";

const LEVEL_CLASSES = [
  "bg-border/60",
  "bg-accent/30",
  "bg-accent/50",
  "bg-accent/75",
  "bg-accent",
];

const dateFormat = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});

/** A GitHub-style grid of the last year: one column per week, darker for more XP. */
export function ActivityHeatmap({
  today,
  xpByDay,
}: {
  today: string;
  xpByDay: XpByDay;
}) {
  const weeks = buildHeatmap(today, xpByDay);
  const active = weeks.flatMap((week) => week.days).filter((day) => day.xp > 0);
  const summary = `Active on ${count(active.length, "day")} in the last ${HEATMAP_WEEKS} weeks`;
  return (
    <section aria-labelledby="activity-heading" className="space-y-3">
      <h2 id="activity-heading" className="text-lg font-semibold">
        Activity
      </h2>
      {/* Reversed, so narrow screens start scrolled to the latest week. The
          right padding fits a month label on that week. */}
      <div className="flex flex-row-reverse overflow-x-auto pb-2">
        <div role="img" aria-label={summary} className="mr-auto flex gap-[3px] pr-4">
          {weeks.map((week) => (
            <div key={week.days[0].date} className="w-3 shrink-0 space-y-[3px]">
              <div className="h-4 text-xs whitespace-nowrap text-muted">
                {week.month}
              </div>
              {week.days.map((day) => (
                <div
                  key={day.date}
                  title={`${day.xp} XP on ${dateFormat.format(new Date(day.date))}`}
                  className={`size-3 rounded-xs ${LEVEL_CLASSES[day.level]}`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className="text-sm text-muted">{summary}.</p>
    </section>
  );
}
