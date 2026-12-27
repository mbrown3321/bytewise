import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildTestProgram } from "@/lib/exercise/harness";
import { createPythonRunner, type PythonRunner } from "./python";

let py: PythonRunner;

beforeAll(async () => {
  py = await createPythonRunner({ timeoutMs: 1000 });
}, 30_000);

afterAll(() => py.dispose());

// Loading Pyodide again after a run is stopped takes a second or so.
describe("the Python runner", { timeout: 30_000 }, () => {
  it("returns what the program printed", async () => {
    expect(await py.run('print("a", 1)\nprint([1, "b"])')).toBe(
      "a 1\n[1, 'b']\n",
    );
  });

  it("answers input() from the expected output and echoes it", async () => {
    const code = 'name = input("Name: ")\nprint(f"Hi {name}")';
    expect(await py.run(code, "Name: Ada\nHi Ada")).toBe("Name: Ada\nHi Ada\n");
  });

  it("shows a traceback of the program's own frames, as /home/you/hello.py", async () => {
    expect(await py.run('print("start")\nundefined_name')).toBe(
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

  it("leaves library frames out of a traceback, and keeps chained ones", async () => {
    const code = [
      "import json",
      "try:",
      '    json.loads("oops")',
      "except ValueError as error:",
      '    raise RuntimeError("bad config") from error',
    ].join("\n");
    expect(await py.run(code)).toBe(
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

  it("keeps the traceback of a syntax error raised while running", async () => {
    expect(await py.run('eval("1 +")')).toContain(
      '  File "/home/you/hello.py", line 1, in <module>',
    );
  });

  it("stops a program that runs too long, and says so", async () => {
    expect(await py.run('print("start")\nwhile True:\n    pass')).toBe(
      "start\n[stopped after 1 seconds]\n",
    );
    expect(await py.run('print("next")')).toBe("next\n");
  });

  it("stops an exercise whose tests each run forever", async () => {
    const program = buildTestProgram(
      "python",
      "def f():\n    while True: pass",
      [
        { name: "one", code: "f()" },
        { name: "two", code: "f()" },
        { name: "three", code: "f()" },
      ],
    );
    expect(await py.run(program)).toMatch(/\[stopped after 1 seconds\]\n$/);
    expect(await py.run('print("next")')).toBe("next\n");
  });

  it("stops a loop that catches every exception", async () => {
    const code = [
      "while True:",
      "    try:",
      "        int(input())",
      "    except:",
      "        pass",
    ].join("\n");
    expect(await py.run(code)).toMatch(/\[stopped after 1 seconds\]\n$/);
  });

  it("stops an async loop that catches being cancelled", async () => {
    const code = [
      "import asyncio",
      "async def main():",
      "    while True:",
      "        try:",
      "            await asyncio.sleep(0.01)",
      "        except BaseException:",
      "            pass",
      "asyncio.run(main())",
    ].join("\n");
    expect(await py.run(code)).toBe("[stopped after 1 seconds]\n");
  });

  it("stops a loop in code that runs as the program ends", async () => {
    const code = [
      "class A:",
      "    def __del__(self):",
      "        while True: pass",
      "a = A()",
    ].join("\n");
    expect(await py.run(code)).toBe("[stopped after 1 seconds]\n");
  });

  it("keeps an unfinished line when it stops a program", async () => {
    const code = 'print("Loading", end="")\nwhile True: pass';
    expect(await py.run(code)).toBe("Loading[stopped after 1 seconds]\n");
  });

  it("reports a program that crashes Python, and recovers", async () => {
    const code = 'import os\nprint("start")\nos._exit(3)';
    expect(await py.run(code)).toMatch(/^start\n\[Python crashed: [^]+\]\n$/);
    expect(await py.run('print("next")')).toBe("next\n");
  });

  it("recovers when Python fails between runs", async () => {
    const code = [
      "from js import setTimeout",
      "from pyodide.ffi import create_proxy",
      'setTimeout(create_proxy(lambda: exec("raise ValueError")), 0)',
    ].join("\n");
    expect(await py.run(code)).toBe("");
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await py.run('print("next")')).toBe("next\n");
  });

  it("says so when it cuts off very long output", async () => {
    const code = "for _ in range(30): print('x' * 50_000)\nprint('END')";
    expect(await py.run(code)).toMatch(
      /x\n\[output cut off after 1000000 characters\]\n$/,
    );
  });

  it("stops a loop that never stops printing", async () => {
    const output = await py.run("while True: print('x' * 50)");
    expect(output).toMatch(/\[stopped after 1 seconds\]\n$/);
  });

  it("shows a KeyboardInterrupt the program raised itself", async () => {
    expect(await py.run("raise KeyboardInterrupt")).toBe(
      [
        "Traceback (most recent call last):",
        '  File "/home/you/hello.py", line 1, in <module>',
        "    raise KeyboardInterrupt",
        "KeyboardInterrupt",
        "",
      ].join("\n"),
    );
  });

  it("answers an input() with no prompt after the line printed before it", async () => {
    const code =
      'print("Enter your name:")\nname = input()\nprint("Hello,", name)';
    const expected = "Enter your name:\nAda\nHello, Ada";
    expect(await py.run(code, expected)).toBe(`${expected}\n`);
  });

  it("shows a syntax error without a traceback", async () => {
    expect(await py.run("if True\n    pass")).toBe(
      [
        '  File "/home/you/hello.py", line 1',
        "    if True",
        "           ^",
        "SyntaxError: expected ':'",
        "",
      ].join("\n"),
    );
  });

  it("runs asyncio with the site's harness", async () => {
    const code = [
      "import asyncio",
      "async def main():",
      "    await asyncio.sleep(0.01)",
      '    print("done")',
      "asyncio.run(main())",
    ].join("\n");
    expect(await py.run(code)).toBe("done\n");
  });

  it("starts each run afresh", async () => {
    await py.run("x = 1");
    expect(await py.run("print('x' in globals())")).toBe("False\n");
  });

  it("ends quietly on exit()", async () => {
    expect(await py.run("print(1)\nexit()\nprint(2)")).toBe("1\n");
  });
});
