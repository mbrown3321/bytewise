import { afterAll, describe, expect, it } from "vitest";
import { createJavaScriptRunner } from "./javascript";

const js = createJavaScriptRunner();
afterAll(() => js.dispose());

describe("the JavaScript runner", () => {
  it("formats console output like the site's console", () => {
    expect(js.run('console.log("a", [1, "b"], { c: 2 });')).toBe(
      'a [1, "b"] { c: 2 }\n',
    );
  });

  it("keeps stdout and stderr in the order they were written", () => {
    expect(js.run("console.log(1); console.error(2); console.log(3);")).toBe(
      "1\n2\n3\n",
    );
  });

  it("answers prompt() from the expected output and echoes it", () => {
    const code = 'const name = prompt("Name: ");\nconsole.log(`Hi ${name}`);';
    expect(js.run(code, "Name: Ada\nHi Ada")).toBe("Name: Ada\nHi Ada\n");
  });

  it("answers a prompt() with no message after the line printed before it", () => {
    const code =
      'console.log("Enter your name:");\nconst name = prompt();\nconsole.log("Hello,", name);';
    const expected = "Enter your name:\nAda\nHello, Ada";
    expect(js.run(code, expected)).toBe(`${expected}\n`);
  });

  it("keeps printed lines that only start like a stack frame", () => {
    expect(js.run('console.log("Schedule:\\n    at 9am: standup");')).toBe(
      "Schedule:\n    at 9am: standup\n",
    );
  });

  it("shows an uncaught error as Node would for /home/you/hello.js", () => {
    expect(js.run("let x = 1;\nundefinedName;")).toBe(
      [
        "/home/you/hello.js:2",
        "undefinedName;",
        "^",
        "",
        "ReferenceError: undefinedName is not defined",
        "",
      ].join("\n"),
    );
  });

  it("keeps only the program's own frames when the lesson shows frames", () => {
    const code = "function f() {\n  missing();\n}\nf();";
    const expected = "ReferenceError: x\n    at f (/home/you/hello.js:2:3)";
    expect(js.run(code, expected)).toContain(
      [
        "ReferenceError: missing is not defined",
        "    at f (/home/you/hello.js:2:3)",
        "    at Object.<anonymous> (/home/you/hello.js:4:1)",
        "",
      ].join("\n"),
    );
  });

  it("runs top-level await as an ES module, as Node does", () => {
    const code = "await null;\nconsole.log(1);\nthrow new Error('late');";
    const output = js.run(code);
    expect(output).toMatch(/^1\nfile:\/\/\/home\/you\/hello\.js:3\n/);
    expect(output).toContain("Error: late");
  });

  it("keeps line numbers when it runs code in an async function", () => {
    const code = "await null;\nconsole.log(1);\nthrow new Error('late');";
    const output = js.run(code, "", { async: true });
    expect(output).toMatch(/^1\n\/home\/you\/hello\.js:3\n/);
  });

  it("has only the site's console methods, and caps output at 1000 lines", () => {
    expect(js.run("console.log(typeof console.table);")).toBe("undefined\n");
    const output = js.run("for (let i = 0; i < 1005; i++) console.log(i);");
    expect(output.split("\n").slice(-3)).toEqual([
      "999",
      "Output stopped after 1000 lines.",
      "",
    ]);
  });
});
