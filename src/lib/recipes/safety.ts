import type { Safety } from "./schema";

/** How each safety level is shown: a label, what it means, and its colors. */
export const SAFETY: Record<
  Safety,
  { label: string; description: string; tone: string }
> = {
  safe: {
    label: "Safe",
    description: "Doesn't change commits or throw away work.",
    tone: "bg-success-soft text-success",
  },
  "rewrites-local-history": {
    label: "Rewrites local history",
    description:
      "Changes commits only you have. Don't use it on commits you've already pushed.",
    tone: "bg-accent-soft text-accent",
  },
  "discards-uncommitted-work": {
    label: "Discards uncommitted work",
    description:
      "Throws away changes you haven't committed. Git has no copy of them, so they can't be brought back.",
    tone: "bg-danger-soft text-danger",
  },
  "rewrites-shared-history": {
    label: "Rewrites shared history",
    description:
      "Changes commits other people may already have. Agree on it with them before you force-push.",
    tone: "bg-danger-soft text-danger",
  },
};
