import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { readLessonSource } from "@/lib/content/loader";
import { getTracks } from "@/lib/manifest";
import { LessonBody } from "./lesson-body";

// LessonBody is an async Server Component, so these tests await it and
// render what it returns. Its "use cache" directive is inert outside Next.

async function renderMdx(source: string) {
  render(await LessonBody({ source, path: "test.mdx" }));
}

describe("LessonBody", () => {
  it("renders markdown with GFM tables", async () => {
    await renderMdx(
      [
        "## Compare",
        "",
        "| Name | Big-O |",
        "| --- | --- |",
        "| lookup | O(1) |",
      ].join("\n"),
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "Compare" }),
    ).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(
      within(table).getByRole("columnheader", { name: "Big-O" }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("cell", { name: "O(1)" }),
    ).toBeInTheDocument();
  });

  it("highlights fenced code with light and dark themes", async () => {
    await renderMdx('```json\n{ "answer": 42 }\n```');
    const pre = document.querySelector("pre");
    expect(pre).toHaveClass("shiki");
    expect(pre).toHaveTextContent('{ "answer": 42 }');
    expect(pre?.querySelector("span[style*='light-dark(']")).not.toBeNull();
  });

  it("styles fences without a language as plain code blocks", async () => {
    await renderMdx("```\nplain output\n```");
    expect(document.querySelector("pre")).toHaveClass("shiki");
  });

  it("rejects a fence in an unknown language", async () => {
    await expect(
      LessonBody({ source: "```notalanguage\nx\n```", path: "test.mdx" }),
    ).rejects.toThrow(/notalanguage/);
  });

  it("renders quizzes, including tags on consecutive lines", async () => {
    await renderMdx(
      [
        '<Quiz title="Check">',
        '  <Question id="q">',
        "    Which is constant time?",
        "    <Option>`O(n)`</Option>",
        "    <Option correct>`O(1)`</Option>",
        "  </Question>",
        "</Quiz>",
      ].join("\n"),
    );
    const quiz = screen.getByRole("region", { name: "Check" });
    expect(
      within(quiz).getByText("Which is constant time?"),
    ).toBeInTheDocument();
    expect(within(quiz).getAllByRole("radio")).toHaveLength(2);
  });

  it("renders <CodeTabs> with highlighted code in both panels", async () => {
    await renderMdx(
      [
        "Shared prose.",
        "",
        "<CodeTabs>",
        "```python",
        "answer = 42",
        "```",
        "```text python",
        "42",
        "```",
        "```js",
        "const answer = 42;",
        "```",
        "</CodeTabs>",
      ].join("\n"),
    );
    const python = screen.getByRole("tabpanel", { name: "Python" });
    // Hidden panels have no accessible name, so find this one by its tab.
    const jsTab = screen.getByRole("tab", { name: "JavaScript" });
    const js = document.getElementById(jsTab.getAttribute("aria-controls")!)!;
    expect(js).not.toBeVisible();

    const [code, output] = python.querySelectorAll("pre");
    expect(code).toHaveClass("shiki");
    expect(code).toHaveTextContent("answer = 42");
    expect(code.querySelector("span[style*='light-dark(']")).not.toBeNull();
    expect(output).toHaveClass("shiki");
    expect(output).toHaveTextContent("42");

    const jsBlocks = js.querySelectorAll("pre");
    expect(jsBlocks).toHaveLength(1);
    expect(jsBlocks[0]).toHaveClass("shiki");
    expect(jsBlocks[0]).toHaveTextContent("const answer = 42;");
    expect(
      jsBlocks[0].querySelector("span[style*='light-dark(']"),
    ).not.toBeNull();
  });

  it("rejects program code that isn't in both languages", async () => {
    await expect(
      LessonBody({
        source: "```python\nx = 1\n```",
        path: "content/test.mdx",
      }),
    ).rejects.toThrow(
      "content/test.mdx:1: `python` code must be in a <CodeTabs>",
    );
  });

  // Rendering the whole curriculum takes about a second alone, but CI runs it
  // beside the rest of the suite, where it once ran past Vitest's 5 s default
  // (MAT-270). It slows with every lesson, so give it plenty of room.
  it("renders every lesson in the real curriculum", async () => {
    const lessons = getTracks().flatMap((track) =>
      track.modules.flatMap((mod) => mod.lessons),
    );
    for (const lesson of lessons) {
      const element = await LessonBody({
        source: readLessonSource(lesson),
        path: `content/${lesson.file}`,
      });
      const { unmount } = render(element);
      unmount();
    }
  }, 30_000);
});
