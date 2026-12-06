// Shared with the runners (MAT-109). Move to src/lib/runner/types.ts once it exists.

/** One line a program printed. */
export type OutputLine = { stream: "stdout" | "stderr"; text: string };

/** How a run ended. */
export type RunResult = { status: "ok" | "error" | "timeout"; error?: string };
