import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { checkReader } from "@/lib/profile/reader";
import { CompletionButton } from "./completion-button";

const { setLessonCompleted } = vi.hoisted(() => ({
  setLessonCompleted: vi.fn(async () => ({})),
}));
vi.mock("@/lib/progress/actions", () => ({ setLessonCompleted }));
vi.mock("@/lib/profile/reader", () => ({
  checkReader: vi.fn(),
  recordReader: vi.fn(),
}));

const hidden = (name: string) =>
  document.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.value;

describe("CompletionButton", () => {
  it("offers to mark an incomplete lesson complete", () => {
    render(
      <CompletionButton readerId="a" lessonId="loops" completed={false} />,
    );
    expect(
      screen.getByRole("button", { name: "Mark complete" }),
    ).toBeInTheDocument();
    expect(hidden("readerId")).toBe("a");
    expect(hidden("lessonId")).toBe("loops");
    expect(hidden("completed")).toBe("true");
  });

  it("shows a completed lesson with an undo", () => {
    render(<CompletionButton readerId="a" lessonId="loops" completed />);
    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Mark as not complete" }),
    ).toBeInTheDocument();
    expect(hidden("completed")).toBe("false");
  });

  it("shows the error when saving fails, and checks who's signed in", async () => {
    setLessonCompleted.mockResolvedValueOnce({ error: "Couldn't save." });
    render(
      <CompletionButton readerId="a" lessonId="loops" completed={false} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Mark complete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't save.",
    );
    // An effect, so it can run just after the error appears.
    await waitFor(() => expect(checkReader).toHaveBeenCalledOnce());
  });
});
