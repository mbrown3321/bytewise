import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Exercise, ExerciseCode, Hint } from "@/components/exercise/exercise";
import type { ExerciseCode as Code } from "@/components/exercise/exercise-client";
import { readLessonItems } from "@/lib/content/lesson-plugins";
import { compileLesson } from "@/lib/content/mdx";
import type { CodeLanguage } from "@/lib/content/code-languages";
import { testsHash } from "./tests-hash";

vi.mock("@/components/exercise/exercise-client", () => ({
  ExerciseClient: () => null,
}));

describe("testsHash", () => {
  it("is a SHA-256 hex digest that changes with the tests", () => {
    const hash = testsHash([{ name: "a", code: "assert True" }]);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(testsHash([{ name: "a", code: "assert False" }])).not.toBe(hash);
    expect(testsHash([{ name: "b", code: "assert True" }])).not.toBe(hash);
  });

  // A difference would block every save.
  it("is the same on the rendered page as in the server action", async () => {
    const source = [
      '<Exercise id="ex">',
      "```python starter\npass\n```",
      "```python test <b> & \"quotes\" 'n' &amp;\nif 1 < 2:\n\tassert '&lt;' != \"\\n\"  \n\n```",
      "```js starter\n\n```",
      "```js test é {x}\nassert(`${1}` === '1' && \"{}\" !== '<');\n```",
      "</Exercise>",
    ].join("\n\n");
    let page: Record<CodeLanguage, Code> | undefined;
    const Probe = (props: { id: string; children: ReactNode }) => {
      page = (Exercise(props) as ReactElement<{ code: typeof page }>).props
        .code;
      return null;
    };
    const { Content } = await compileLesson(source, "lesson");
    renderToStaticMarkup(
      <Content components={{ Exercise: Probe, ExerciseCode, Hint }} />,
    );
    const server = readLessonItems(source, "lesson").exercises.get("ex")!;
    expect(server.testsHash).toEqual({
      python: testsHash(server.tests.python),
      javascript: testsHash(server.tests.javascript),
    });
    expect({
      python: page?.python.testsHash,
      javascript: page?.javascript.testsHash,
    }).toEqual(server.testsHash);
  });
});
