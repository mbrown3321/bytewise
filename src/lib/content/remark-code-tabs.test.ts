import { compile } from "@mdx-js/mdx";
import { describe, expect, it } from "vitest";
import { loadTracks, readLessonSource } from "./loader";
import { remarkCodeTabs, SINGLE_LANGUAGE_LESSONS } from "./remark-code-tabs";

const fence = (lang: string, body = "x") => ["```" + lang, body, "```"];

const tabs = (...fences: string[][]) =>
  ["<CodeTabs>", ...fences.flat(), "</CodeTabs>"].join("\n");

const PYTHON = fence("python", 'print("hi")');
const JS = fence("js", 'console.log("hi");');

function check(
  source: string,
  options?: Parameters<typeof remarkCodeTabs>[0],
  path = "content/test.mdx",
) {
  return compile(
    { value: source, path },
    { remarkPlugins: [[remarkCodeTabs, options]] },
  );
}

describe("remarkCodeTabs", () => {
  it("accepts a Python and a JavaScript block in either order", async () => {
    await expect(check(tabs(PYTHON, JS))).resolves.toBeDefined();
    await expect(check(tabs(JS, PYTHON))).resolves.toBeDefined();
    await expect(
      check(tabs(fence("py"), fence("javascript"))),
    ).resolves.toBeDefined();
  });

  it("accepts tags with blank lines around the fences", async () => {
    const source = ["<CodeTabs>", "", ...PYTHON, "", ...JS, "", "</CodeTabs>"];
    await expect(check(source.join("\n"))).resolves.toBeDefined();
  });

  it("accepts per-language output blocks that name their tab", async () => {
    await expect(
      check(tabs(PYTHON, fence("text python"), JS, fence("text js"))),
    ).resolves.toBeDefined();
    await expect(
      check(tabs(PYTHON, JS, fence("console javascript"), fence("text py"))),
    ).resolves.toBeDefined();
  });

  it("accepts language-neutral blocks outside <CodeTabs>", async () => {
    for (const lang of [
      "",
      "text",
      "bash",
      "shell",
      "console",
      "json",
      "sql",
      "dockerfile",
      "jsx",
      "vue",
      "angular-ts",
      "c",
      "asm",
    ]) {
      await expect(check(fence(lang).join("\n"))).resolves.toBeDefined();
    }
  });

  it.each(["python", "py", "js", "javascript", "ts", "java", "rust"])(
    "rejects a bare %s block",
    async (lang) => {
      await expect(check(fence(lang).join("\n"))).rejects.toThrow(
        `content/test.mdx:1: \`${lang}\` code must be in a <CodeTabs>`,
      );
    },
  );

  it("rejects bare program code nested in other elements", async () => {
    const source = [
      "<Quiz>",
      "",
      "- item",
      "",
      "  " + "```js",
      "  x",
      "  ```",
      "",
      "</Quiz>",
    ];
    await expect(check(source.join("\n"))).rejects.toThrow(
      /must be in a <CodeTabs>/,
    );
  });

  it("rejects <CodeTabs> missing a language", async () => {
    await expect(check(tabs(PYTHON))).rejects.toThrow(
      "content/test.mdx:1: <CodeTabs> needs a JavaScript code block.",
    );
    await expect(check(tabs(JS))).rejects.toThrow(
      "<CodeTabs> needs a Python code block.",
    );
  });

  it("rejects two blocks in the same language", async () => {
    await expect(check(tabs(PYTHON, JS, fence("py")))).rejects.toThrow(
      "content/test.mdx:8: <CodeTabs> has more than one Python code block.",
    );
  });

  it("rejects other program languages inside <CodeTabs>", async () => {
    await expect(check(tabs(PYTHON, JS, fence("ts")))).rejects.toThrow(
      "<CodeTabs> holds Python and JavaScript code, not `ts`.",
    );
  });

  it("rejects output placed before its language's code", async () => {
    await expect(check(tabs(fence("text python"), PYTHON, JS))).rejects.toThrow(
      "Put the Python code before its `text` block.",
    );
  });

  it("treats fence languages as case-sensitive, like Shiki", async () => {
    await expect(check(fence("Python").join("\n"))).rejects.toThrow(
      /`Python` code must be in a <CodeTabs>/,
    );
  });

  it("rejects a neutral block that doesn't name its tab", async () => {
    await expect(check(tabs(PYTHON, fence("text"), JS))).rejects.toThrow(
      /`text` block inside <CodeTabs> must name the tab it belongs to/,
    );
    await expect(check(tabs(PYTHON, fence("text ruby"), JS))).rejects.toThrow(
      /must name the tab/,
    );
  });

  it("rejects anything but fences inside <CodeTabs>", async () => {
    const source = [
      "<CodeTabs>",
      "",
      "Some prose.",
      "",
      ...PYTHON,
      ...JS,
      "</CodeTabs>",
    ];
    await expect(check(source.join("\n"))).rejects.toThrow(
      "content/test.mdx:3: <CodeTabs> can hold only fenced code blocks.",
    );
  });

  it("rejects inline <CodeTabs> and hand-written <CodePanel>", async () => {
    await expect(check("Text <CodeTabs></CodeTabs> here.")).rejects.toThrow(
      /on their own lines/,
    );
    await expect(
      check('<CodePanel language="python">\n```py\nx\n```\n</CodePanel>'),
    ).rejects.toThrow(/<CodePanel> is internal/);
  });

  it("lets exempt lessons keep bare program code, but still checks <CodeTabs>", async () => {
    const options = { allowSingleLanguage: new Set(["content/old.mdx"]) };
    await expect(
      check(fence("python").join("\n"), options, "content/old.mdx"),
    ).resolves.toBeDefined();
    await expect(
      check(tabs(PYTHON), options, "content/old.mdx"),
    ).rejects.toThrow(/needs a JavaScript code block/);
  });

  it("accepts a valueless `type` attribute for type-along blocks", async () => {
    const source = tabs(PYTHON, JS).replace("<CodeTabs>", "<CodeTabs type>");
    await expect(check(source)).resolves.toBeDefined();
  });

  it("rejects other attributes, and `type` with a value", async () => {
    const withTag = (tag: string) =>
      tabs(PYTHON, JS).replace("<CodeTabs>", tag);
    await expect(check(withTag('<CodeTabs lang="py">'))).rejects.toThrow(
      "content/test.mdx:1: <CodeTabs> takes only the `type` attribute, not `lang`.",
    );
    await expect(check(withTag("<CodeTabs {...props}>"))).rejects.toThrow(
      /not spread/,
    );
    await expect(check(withTag('<CodeTabs type="yes">'))).rejects.toThrow(
      "Write the type-along attribute without a value: <CodeTabs type>.",
    );
  });

  it("passes each program's source to its panel", async () => {
    const output = await check(
      tabs(fence("python", 'print("a")\nprint("b")'), fence("text python"), JS),
    );
    expect(String(output)).toContain('code: "print(\\"a\\")\\nprint(\\"b\\")"');
    expect(String(output)).toContain('code: "console.log(\\"hi\\");"');
  });

  // When a lesson is converted (MAT-159), this fails until it's
  // removed from the list, so the list can't outlive its purpose.
  it("exempts only real lessons that still need it", async () => {
    const lessons = loadTracks().flatMap((track) =>
      track.modules.flatMap((mod) => mod.lessons),
    );
    for (const path of SINGLE_LANGUAGE_LESSONS) {
      const lesson = lessons.find((l) => `content/${l.file}` === path);
      expect(lesson, path).toBeDefined();
      await expect(
        check(
          readLessonSource(lesson!),
          { allowSingleLanguage: new Set() },
          path,
        ),
      ).rejects.toThrow(/must be in a <CodeTabs>/);
    }
  });
});
