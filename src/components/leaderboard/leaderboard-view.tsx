import clsx from "clsx";
import Link from "next/link";
import { authHref } from "@/lib/auth/redirect";
import {
  LEADERBOARD_SIZE,
  type LeaderboardEntry,
} from "@/lib/leaderboard/queries";
import { nextWeekReset, timeUntil } from "@/lib/leaderboard/week";
import { LEADERBOARD_PATH, linkClass } from "@/lib/site";

const numberFormat = new Intl.NumberFormat("en");

/** The signed-in reader, or null when signed out. */
export type LeaderboardViewer = { username: string; optedIn: boolean } | null;

export function LeaderboardView({
  entries,
  viewer,
  now,
}: {
  entries: LeaderboardEntry[];
  viewer: LeaderboardViewer;
  /** When the page was rendered, for the time until the reset. */
  now: Date;
}) {
  const onBoard =
    viewer !== null &&
    entries.some((entry) => entry.username === viewer.username);
  return (
    <div className="space-y-6">
      <p className="text-muted">
        Readers ranked by XP earned this week. It resets every Monday at 00:00
        UTC, in {timeUntil(now, nextWeekReset(now))}.
      </p>
      {!onBoard && (
        <ViewerNote viewer={viewer} full={entries.length >= LEADERBOARD_SIZE} />
      )}
      {entries.length === 0 ? (
        <p>No one is on the leaderboard yet this week.</p>
      ) : (
        <table className="w-full text-left">
          <thead className="border-b border-border text-sm text-muted">
            <tr>
              <th scope="col" className="w-16 py-2 font-normal">
                Rank
              </th>
              <th scope="col" className="py-2 font-normal">
                Reader
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                XP this week
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => {
              const isViewer = entry.username === viewer?.username;
              return (
                <tr
                  key={entry.username}
                  aria-current={isViewer || undefined}
                  className={clsx(
                    "border-b border-border",
                    isViewer && "bg-accent-soft font-semibold",
                  )}
                >
                  <td className="py-2 pl-2 tabular-nums">{entry.rank}</td>
                  <td className="py-2">
                    <Link href={`/u/${entry.username}`} className={linkClass}>
                      {entry.display_name ?? entry.username}
                    </Link>
                    {isViewer && <span className="text-muted"> (you)</span>}
                  </td>
                  <td className="py-2 pr-2 text-right tabular-nums">
                    {numberFormat.format(entry.weekly_xp)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

// Why the reader isn't on the board, and what to do about it.
function ViewerNote({
  viewer,
  full,
}: {
  viewer: LeaderboardViewer;
  /** Whether the board is full, so readers with XP can be left off it. */
  full: boolean;
}) {
  let message: React.ReactNode;
  if (!viewer) {
    message = (
      <>
        <Link href={authHref("/login", LEADERBOARD_PATH)} className={linkClass}>
          Sign in
        </Link>{" "}
        and turn on the leaderboard in your settings to appear here.
      </>
    );
  } else if (!viewer.optedIn) {
    message = (
      <>
        You&apos;re not on the leaderboard. Turn it on in{" "}
        <Link href="/settings" className={linkClass}>
          Settings
        </Link>{" "}
        to appear here.
      </>
    );
  } else {
    message = full
      ? `You're not in this week's top ${LEADERBOARD_SIZE} yet. Earn XP to climb in.`
      : "You'll appear here once you earn XP this week.";
  }
  return (
    <p className="rounded-md border border-border p-3 text-sm">{message}</p>
  );
}
