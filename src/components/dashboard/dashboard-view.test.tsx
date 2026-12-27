import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { LessonSummary } from "@/lib/content/loader";
import { DashboardView } from "./dashboard-view";

const loops: LessonSummary = {
  id: "loops",
  trackSlug: "foundations",
  moduleSlug: "basics",
  slug: "loops",
  title: "Loops",
  summary: "",
  minutes: 5,
  file: "loops.mdx",
};

describe("DashboardView", () => {
  it("links to the next lesson in each started track", () => {
    render(
      <DashboardView
        dashboard={{
          overall: { done: 1, total: 10 },
          tracks: [
            {
              track: { slug: "foundations", title: "Foundations" },
              progress: { done: 1, total: 4 },
              next: loops,
            },
            {
              track: { slug: "cs", title: "CS" },
              progress: { done: 2, total: 2 },
              next: null,
            },
          ],
          recent: [{ lesson: loops, completed: false }],
        }}
      />,
    );
    expect(screen.getByRole("link", { name: "Next: Loops →" })).toHaveAttribute(
      "href",
      "/learn/foundations/basics/loops",
    );
    expect(screen.getByText("Track complete.")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Overall progress" }),
    ).toHaveAttribute("aria-valuenow", "10");
    expect(screen.getByText("In progress")).toBeInTheDocument();
  });

  it("points new users at the tracks", () => {
    render(
      <DashboardView
        dashboard={{ overall: { done: 0, total: 3 }, tracks: [], recent: [] }}
      />,
    );
    expect(screen.getByRole("link", { name: "Pick a track" })).toHaveAttribute(
      "href",
      "/learn",
    );
    expect(screen.queryByText("Recent activity")).not.toBeInTheDocument();
  });
});
