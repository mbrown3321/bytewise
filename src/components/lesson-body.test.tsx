import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { getTracks, readLessonSource } from "@/lib/content/loader";
import { LessonBody } from "./lesson-body";

// LessonBody is an async Server Component, so these tests await it and
// render what it returns. Its "use cache" directive is inert outside Next.

async function renderMdx(source: string) {
  render(await LessonBody({ source, file: "test.mdx" }));
}

describe("LessonBody", () => {
  it("renders markdown with GFM tables", async () => {
    await renderMdx(
      ["## Compare", "", "| Name | Big-O |", "| --- | --- |", "| lookup | O(1) |"].join(
        "\n",
      ),
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "Compare" }),
    ).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(
      within(table).getByRole("columnheader", { name: "Big-O" }),
    ).toBeInTheDocument();
    expect(within(table).getByRole("cell", { name: "O(1)" })).toBeInTheDocument();
  });

  it("highlights fenced code with light and dark themes", async () => {
    await renderMdx("```js\nconst answer = 42;\n```");
    const pre = document.querySelector("pre");
    expect(pre).toHaveClass("shiki");
    expect(pre).toHaveTextContent("const answer = 42;");
    expect(pre?.querySelector("span[style*='light-dark(']")).not.toBeNull();
  });

  it("styles fences without a language as plain code blocks", async () => {
    await renderMdx("```\nplain output\n```");
    expect(document.querySelector("pre")).toHaveClass("shiki");
  });

  it("rejects a fence in an unknown language", async () => {
    await expect(
      LessonBody({ source: "```notalanguage\nx\n```", file: "test.mdx" }),
    ).rejects.toThrow(/notalanguage/);
  });

  it("renders quizzes, including tags on consecutive lines", async () => {
    await renderMdx(
      [
        '<Quiz title="Check">',
        "  <Question>",
        "    Which is constant time?",
        "    <Option>`O(n)`</Option>",
        "    <Option correct>`O(1)`</Option>",
        "  </Question>",
        "</Quiz>",
      ].join("\n"),
    );
    const quiz = screen.getByRole("region", { name: "Check" });
    expect(within(quiz).getByText("Which is constant time?")).toBeInTheDocument();
    expect(within(quiz).getAllByRole("radio")).toHaveLength(2);
  });

  it("renders every lesson in the real curriculum", async () => {
    const lessons = getTracks().flatMap((track) =>
      track.modules.flatMap((mod) => mod.lessons),
    );
    for (const lesson of lessons) {
      const element = await LessonBody({
        source: readLessonSource(lesson),
        file: lesson.file,
      });
      const { unmount } = render(element);
      unmount();
    }
  });
});
