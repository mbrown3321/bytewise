import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CompletionButton } from "./completion-button";

const { setLessonCompleted } = vi.hoisted(() => ({
  setLessonCompleted: vi.fn(async () => ({})),
}));
vi.mock("@/lib/progress/actions", () => ({ setLessonCompleted }));

const hidden = (name: string) =>
  document.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.value;

describe("CompletionButton", () => {
  it("offers to mark an incomplete lesson complete", () => {
    render(<CompletionButton lessonId="loops" completed={false} />);
    expect(
      screen.getByRole("button", { name: "Mark complete" }),
    ).toBeInTheDocument();
    expect(hidden("lessonId")).toBe("loops");
    expect(hidden("completed")).toBe("true");
  });

  it("shows a completed lesson with an undo", () => {
    render(<CompletionButton lessonId="loops" completed />);
    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Mark as not complete" }),
    ).toBeInTheDocument();
    expect(hidden("completed")).toBe("false");
  });

  it("shows the error when saving fails", async () => {
    setLessonCompleted.mockResolvedValueOnce({ error: "Couldn't save." });
    render(<CompletionButton lessonId="loops" completed={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Mark complete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't save.",
    );
  });
});
