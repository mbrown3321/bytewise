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

  it("runs top-level await, keeping line numbers", () => {
    const code = "await null;\nconsole.log(1);\nthrow new Error('late');";
    const output = js.run(code);
    expect(output).toMatch(/^1\n\/home\/you\/hello\.js:3\n/);
    expect(output).toContain("Error: late");
  });
});
