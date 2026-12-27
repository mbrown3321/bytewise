import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPythonRunner, type PythonRunner } from "./python";

let py: PythonRunner;

beforeAll(async () => {
  py = await createPythonRunner({ timeoutMs: 500 });
}, 30_000);

afterAll(() => py.dispose());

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

  it("leaves library frames out of a traceback, and keeps chained ones", () => {
    const code = [
      "import json",
      "try:",
      '    json.loads("oops")',
      "except ValueError as error:",
      '    raise RuntimeError("bad config") from error',
    ].join("\n");
    expect(py.run(code)).toBe(
      [
        "Traceback (most recent call last):",
        '  File "/home/you/hello.py", line 3, in <module>',
        '    json.loads("oops")',
        "    ~~~~~~~~~~^^^^^^^^",
        "json.decoder.JSONDecodeError: Expecting value: line 1 column 1 (char 0)",
        "",
        "The above exception was the direct cause of the following exception:",
        "",
        "Traceback (most recent call last):",
        '  File "/home/you/hello.py", line 5, in <module>',
        '    raise RuntimeError("bad config") from error',
        "RuntimeError: bad config",
        "",
      ].join("\n"),
    );
  });

  it("keeps the traceback of a syntax error raised while running", () => {
    expect(py.run('eval("1 +")')).toContain(
      '  File "/home/you/hello.py", line 1, in <module>',
    );
  });

  it("stops a program that runs too long, and says so", () => {
    expect(py.run('print("start")\nwhile True:\n    pass')).toBe(
      "start\n[stopped after 0.5 seconds]\n",
    );
    expect(py.run('print("next")')).toBe("next\n");
  });

  it("answers an input() with no prompt after the line printed before it", () => {
    const code =
      'print("Enter your name:")\nname = input()\nprint("Hello,", name)';
    const expected = "Enter your name:\nAda\nHello, Ada";
    expect(py.run(code, expected)).toBe(`${expected}\n`);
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
