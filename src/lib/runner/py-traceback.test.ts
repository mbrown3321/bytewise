import { describe, expect, it } from "vitest";
import { trimTraceback } from "./py-traceback";

const PYODIDE_FRAMES = `  File "/lib/python3.14/site-packages/_pyodide/_base.py", line 597, in eval_code
    .run(globals, locals)
     ^^^^^^^^^^^^^^^^^^^^
  File "/lib/python3.14/site-packages/_pyodide/_base.py", line 411, in run
    coroutine = eval(self.code, globals, locals)`;

describe("trimTraceback", () => {
  it("keeps only the reader's frames and reports the last line number", () => {
    const tb = `Traceback (most recent call last):
${PYODIDE_FRAMES}
  File "main.py", line 4, in <module>
    greet()
  File "main.py", line 2, in greet
    return 1 / 0
           ~~^~~
ZeroDivisionError: division by zero
`;
    expect(trimTraceback(tb)).toEqual({
      text: `Traceback (most recent call last):
  File "main.py", line 4, in <module>
    greet()
  File "main.py", line 2, in greet
    return 1 / 0
           ~~^~~
ZeroDivisionError: division by zero`,
      summary: "ZeroDivisionError: division by zero (line 2)",
    });
  });

  it("drops library frames the reader's code called into", () => {
    const tb = `Traceback (most recent call last):
${PYODIDE_FRAMES}
  File "main.py", line 2, in <module>
    json.loads("{")
  File "/lib/python314.zip/json/__init__.py", line 352, in loads
    return _default_decoder.decode(s)
json.decoder.JSONDecodeError: Expecting property name enclosed in double quotes: line 1 column 2 (char 1)`;
    const { text, summary } = trimTraceback(tb);
    expect(text).not.toContain("json/__init__.py");
    expect(text).not.toContain("_default_decoder");
    expect(summary).toBe(
      "json.decoder.JSONDecodeError: Expecting property name enclosed in double quotes: line 1 column 2 (char 1) (line 2)",
    );
  });

  it("keeps a syntax error's source line and caret", () => {
    const tb = `Traceback (most recent call last):
${PYODIDE_FRAMES}
  File "main.py", line 2
    x = = 1
        ^
SyntaxError: invalid syntax`;
    expect(trimTraceback(tb)).toEqual({
      text: `Traceback (most recent call last):
  File "main.py", line 2
    x = = 1
        ^
SyntaxError: invalid syntax`,
      summary: "SyntaxError: invalid syntax (line 2)",
    });
  });

  it("trims each traceback in a chain and drops headers left with no frames", () => {
    const tb = `Traceback (most recent call last):
  File "main.py", line 2, in <module>
    int("x")
ValueError: invalid literal for int() with base 10: 'x'

During handling of the above exception, another exception occurred:

Traceback (most recent call last):
${PYODIDE_FRAMES}
  File "main.py", line 4, in <module>
    raise RuntimeError("bad")
RuntimeError: bad`;
    const { text, summary } = trimTraceback(tb);
    expect(text).not.toContain("_pyodide");
    expect(text.match(/Traceback/g)).toHaveLength(2);
    expect(summary).toBe("RuntimeError: bad (line 4)");

    expect(
      trimTraceback(
        `Traceback (most recent call last):\n${PYODIDE_FRAMES}\nMemoryError`,
      ),
    ).toEqual({
      text: "MemoryError",
      summary: "MemoryError",
    });
  });

  it("keeps a source line that starts like a group's margin", () => {
    const tb = `Traceback (most recent call last):
  File "main.py", line 2, in <module>
    | missing
      ^^^^^^^
NameError: name 'missing' is not defined`;
    expect(trimTraceback(tb)).toEqual({
      text: tb,
      summary: "NameError: name 'missing' is not defined (line 2)",
    });
  });

  it("summarizes the exception raised after a group", () => {
    const tb = `  + Exception Group Traceback (most recent call last):
  |   File "main.py", line 3, in <module>
  |     work()
  | ExceptionGroup: failed (1 sub-exception)
  +-+---------------- 1 ----------------
    | ValueError: inner
    +------------------------------------

During handling of the above exception, another exception occurred:

Traceback (most recent call last):
  File "main.py", line 5, in <module>
    1 / 0
    ~~^~~
ZeroDivisionError: division by zero`;
    expect(trimTraceback(tb)).toEqual({
      text: tb,
      summary: "ZeroDivisionError: division by zero (line 5)",
    });
  });
});
