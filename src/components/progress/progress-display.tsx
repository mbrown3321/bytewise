import Link from "next/link";
import { authHref } from "@/lib/auth/redirect";
import { type Progress, percent } from "@/lib/progress/progress";

// Presentational pieces for lesson progress. The async slots in
// progress-slots.tsx load the data and render these.

export function ProgressBar({
  progress,
  label,
}: {
  progress: Progress;
  label: string;
}) {
  const value = percent(progress);
  return (
    <div className="mt-4 flex items-center gap-3">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-valuetext={`${progress.done} of ${progress.total} lessons complete`}
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-border"
      >
        <div className="h-full bg-accent" style={{ width: `${value}%` }} />
      </div>
      <span className="font-mono text-xs text-muted">
        {progress.done}/{progress.total}
      </span>
    </div>
  );
}

export function CompletedMark() {
  return (
    <span className="inline-flex items-center gap-1 text-sm font-medium text-accent">
      <span aria-hidden>✓</span> Completed
    </span>
  );
}

export function SignInToSaveProgress({ from }: { from: string }) {
  return (
    <p className="text-muted">
      <Link
        href={authHref("/login", from)}
        className="font-medium text-accent hover:underline"
      >
        Sign in
      </Link>{" "}
      to save your progress.
    </p>
  );
}
