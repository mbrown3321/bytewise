import { beforeAll, describe, expect, it } from "vitest";
import { createPythonRunner, type PythonRunner } from "./python";

let py: PythonRunner;

beforeAll(async () => {
  py = await createPythonRunner();
}, 30_000);

describe("the Python runner", () => {
  it("returns what the program printed", () => {
    expect(py.run('print("a", 1)\nprint([1, "b"])')).toBe("a 1\n[1, 'b']\n");
  });

  it("answers input() from the expected output and echoes it", () => {
    const code = 'name = input("Name: ")\nprint(f"Hi {name}")';
    expect(py.run(code, "Name: Ada\nHi Ada")).toBe("Name: Ada\nHi Ada\n");
  });

  it("shows a traceback of the program's own frames, as /home/you/hello.py", () => {
    expect(py.run('print("start")\nundefined_name')).toBe(
      [
        "start",
        "Traceback (most recent call last):",
        '  File "/home/you/hello.py", line 2, in <module>',
        "    undefined_name",
        "NameError: name 'undefined_name' is not defined",
        "",
      ].join("\n"),
    );
  });

  it("shows a syntax error without a traceback", () => {
    expect(py.run("if True\n    pass")).toBe(
      [
        '  File "/home/you/hello.py", line 1',
        "    if True",
        "           ^",
        "SyntaxError: expected ':'",
        "",
      ].join("\n"),
    );
  });

  it("runs asyncio with the site's harness", () => {
    const code = [
      "import asyncio",
      "async def main():",
      "    await asyncio.sleep(0.01)",
      '    print("done")',
      "asyncio.run(main())",
    ].join("\n");
    expect(py.run(code)).toBe("done\n");
  });

  it("starts each run afresh", () => {
    py.run("x = 1");
    expect(py.run("print('x' in globals())")).toBe("False\n");
  });

  it("ends quietly on exit()", () => {
    expect(py.run("print(1)\nexit()\nprint(2)")).toBe("1\n");
  });
});
