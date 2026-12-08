/** What badge rules can check. Undoing a lesson doesn't lower any of these. */
export type Stats = {
  lessonsCompleted: number;
  exercisesPassed: number;
  /** Modules with every current lesson completed. */
  modulesCompleted: number;
  /** In days. */
  longestStreak: number;
};

export type Badge = {
  /** A slug of up to 50 characters, saved in user_achievements. Never change it. */
  id: string;
  title: string;
  /** How to earn it. */
  description: string;
  /** An emoji. */
  icon: string;
  check: (stats: Stats) => boolean;
};

/** Every badge, in display order. To add one, add it here. */
export const BADGES: readonly Badge[] = [
  {
    id: "first-steps",
    title: "First Steps",
    description: "Complete your first lesson.",
    icon: "👣",
    check: (stats) => stats.lessonsCompleted >= 1,
  },
  {
    id: "hello-world",
    title: "Hello World",
    description: "Pass your first exercise.",
    icon: "👋",
    check: (stats) => stats.exercisesPassed >= 1,
  },
  {
    id: "on-a-roll",
    title: "On a Roll",
    description: "Reach a 3-day streak.",
    icon: "🔥",
    check: (stats) => stats.longestStreak >= 3,
  },
  {
    id: "week-warrior",
    title: "Week Warrior",
    description: "Reach a 7-day streak.",
    icon: "⚡",
    check: (stats) => stats.longestStreak >= 7,
  },
  {
    id: "module-master",
    title: "Module Master",
    description: "Complete every lesson in a module.",
    icon: "🎓",
    check: (stats) => stats.modulesCompleted >= 1,
  },
];
