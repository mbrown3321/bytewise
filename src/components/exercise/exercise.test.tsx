import { Activity } from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { setCodeLanguage } from "@/components/code-tabs/code-language";
import { redo, undo } from "@codemirror/commands";
import { EditorView } from "@codemirror/view";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetSharedRunners } from "@/components/code-editor/use-code-run";
import { RESULT_MARKER } from "@/lib/exercise/harness";
import { resetDrafts } from "@/lib/exercise/drafts";
import { resetReader } from "@/lib/profile/reader";
import { ReaderGuard } from "@/components/auth/reader-guard";
import type { RunOptions, RunResult, Runner } from "@/lib/runner/types";
import type { CodeLanguage } from "@/lib/content/code-languages";
import type { AttemptResult } from "@/lib/progress/attempts";
import { CHECK_VERSION_EVENT } from "@/lib/version";
import { Exercise, ExerciseCode, Hint } from "./exercise";
import { LessonIdProvider } from "@/components/lesson-id";
import { ExerciseClient } from "./exercise-client";
import {
  EXERCISE_PASSED_EVENT,
  type ExerciseCode as Code,
} from "./use-exercise";

vi.mock("@/lib/profile/actions", () => ({ savePreferredLanguage: vi.fn() }));
// The signed-in reader's id; undefined when signed out.
const session: { userId?: string } = {};
vi.mock("@/lib/profile/client", () => ({
  fetchPreferredLanguage: vi.fn(async () => undefined),
  getSessionUserId: vi.fn(async () => session.userId),
}));
// Like the server, saves only for the signed-in reader's own page.
const submitAttempt = vi.fn(
  async (_input: unknown, readerId: string): Promise<AttemptResult> => ({
    saved: readerId === session.userId,
  }),
);
vi.mock("@/lib/progress/actions", () => ({
  submitAttempt: (input: unknown, readerId: string) =>
    submitAttempt(input, readerId),
}));
const fetchLatestCode = vi.fn(
  async (): Promise<Partial<Record<CodeLanguage, string>>> => ({}),
);
vi.mock("@/lib/exercise/client", () => ({
  fetchLatestCode: () => fetchLatestCode(),
}));

beforeEach(() => {
  session.userId = undefined;
  resetReader();
  resetDrafts();
  sessionStorage.clear();
  localStorage.clear();
  window.matchMedia = vi.fn(() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});

const CODE: Record<CodeLanguage, Code> = {
  python: {
    starter: "def f(): pass",
    tests: [{ name: "one", code: "assert f() == 1" }],
    testsHash: "py-hash",
  },
  javascript: {
    starter: "function f() {}",
    tests: [{ name: "one", code: "assert(f() === 1);" }],
    testsHash: "js-hash",
  },
};

type Script = (
  code: string,
  options: RunOptions,
) => RunResult | Promise<RunResult>;

// The runners useCodeRun creates run whatever the current test scripts.
let script: Script = () => ({ status: "ok" });
const run = vi.fn(async (code: string, options: RunOptions) => {
  options.onStatus?.("running");
  return script(code, options);
});
const fakeRunner = (): Runner => ({ run, dispose: vi.fn() });
const createJsRunner = vi.fn(fakeRunner);
const createPyRunner = vi.fn(fakeRunner);
vi.mock("@/lib/runner/js-runner", () => ({
  createJsRunner: () => createJsRunner(),
}));
vi.mock("@/lib/runner/py-runner", () => ({
  createPyRunner: () => createPyRunner(),
}));

afterEach(() => {
  resetSharedRunners();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const results = (result?: unknown) =>
  result === undefined ? "" : RESULT_MARKER + JSON.stringify(result);

async function setup(
  nextScript: Script,
  props: Partial<Parameters<typeof ExerciseClient>[0]> = {},
) {
  script = nextScript;
  render(
    <ExerciseClient id="ex" code={CODE} hints={["First", "Second"]} {...props}>
      <p>Write f.</p>
    </ExerciseClient>,
  );
  await screen.findByRole("textbox", { name: "Python code" });
  return { run };
}

const click = (name: string | RegExp) =>
  act(async () => fireEvent.click(screen.getByRole("button", { name })));

/** Replaces the editor's text. */
function type(box: HTMLElement, text: string) {
  const view = EditorView.findFromDOM(box)!;
  act(() =>
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: text },
    }),
  );
}

describe("ExerciseClient", () => {
  it("shows the prompt and the starter in the reader's language", async () => {
    await setup(() => ({ status: "ok" }));
    expect(screen.getByText("Write f.")).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Python code" }),
    ).toHaveTextContent("def f(): pass");
  });

  it("runs the tests on Check and shows each result, keeping printed output", async () => {
    const { run } = await setup((_, { onOutput }) => {
      onOutput({ stream: "stdout", text: "debug" });
      onOutput({
        stream: "stdout",
        text: results({
          name: "one",
          passed: false,
          message: "Expected 1, got None",
        }),
      });
      return { status: "ok" };
    });
    await click("Check");
    expect(run.mock.calls[0][0]).toContain("_bytewise_run_tests");
    expect(screen.getByRole("log")).toHaveTextContent("debug");
    expect(screen.getByRole("log")).not.toHaveTextContent(RESULT_MARKER);
    const list = screen.getByRole("list", { name: "Test results" });
    expect(list).toHaveTextContent("✗ Failed: one");
    expect(list).toHaveTextContent("Expected 1, got None");
    expect(screen.getByText("0 of 1 tests passed.")).toBeInTheDocument();
  });

  it("asks for a version check on Check", async () => {
    const listener = vi.fn();
    window.addEventListener(CHECK_VERSION_EVENT, listener);
    await setup(() => ({ status: "ok" }));
    await click("Check");
    window.removeEventListener(CHECK_VERSION_EVENT, listener);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  // Next hides the page in an <Activity> when the reader navigates away.
  it.each([
    ["edits", false, "x = 1"],
    ["a Reset of restored code", true, CODE.python.starter],
    ["a Reset of new code", false, CODE.python.starter],
  ])(
    "keeps %s when the reader navigates away and back",
    async (_, reset, text) => {
      if (reset) fetchLatestCode.mockResolvedValue({ python: "saved = 1" });
      script = () => ({ status: "ok" });
      const page = (mode: "visible" | "hidden") => (
        <Activity mode={mode}>
          <LessonIdProvider lessonId="l">
            <ExerciseClient id="ex" code={CODE} hints={[]} />
          </LessonIdProvider>
        </Activity>
      );
      const { rerender } = render(page("visible"));
      const box = () => screen.findByRole("textbox", { name: "Python code" });
      if (reset) {
        await waitFor(async () =>
          expect(await box()).toHaveTextContent("saved = 1"),
        );
        await click("Reset");
      } else {
        type(await box(), "x = 1");
        if (text !== "x = 1") await click("Reset");
      }
      await act(async () => rerender(page("hidden")));
      // Saved since the page first loaded, e.g. by a Check before the Reset.
      fetchLatestCode.mockResolvedValue({ python: "newer = 1" });
      await act(async () => rerender(page("visible")));
      fetchLatestCode.mockResolvedValue({});
      expect(await box()).toHaveTextContent(text);
      await click("Run");
      expect(run.mock.calls.at(-1)?.[0]).toBe(text);
    },
  );

  it("announces when every test passes", async () => {
    const onAllPassed = vi.fn();
    const listener = vi.fn();
    window.addEventListener(EXERCISE_PASSED_EVENT, listener);
    await setup(
      (_, { onOutput }) => {
        onOutput({
          stream: "stdout",
          text: results({ name: "one", passed: true }),
        });
        return { status: "ok" };
      },
      { onAllPassed },
    );
    await click("Check");
    expect(screen.getByText("All tests passed!")).toBeInTheDocument();
    expect(onAllPassed).toHaveBeenCalledWith({ id: "ex", language: "python" });
    expect((listener.mock.calls[0][0] as CustomEvent).detail).toEqual({
      id: "ex",
      language: "python",
    });
    window.removeEventListener(EXERCISE_PASSED_EVENT, listener);
  });

  it("ignores results that don't match the tests", async () => {
    const onAllPassed = vi.fn();
    await setup(
      (_, { onOutput }) => {
        // A result line for a test that doesn't exist.
        onOutput({
          stream: "stdout",
          text: results({ name: "fake", passed: true }),
        });
        return { status: "ok" };
      },
      { onAllPassed },
    );
    await click("Check");
    expect(onAllPassed).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "The tests didn't run",
    );
  });

  it("explains a timeout or an error once, with the details in the console", async () => {
    let result: RunResult = { status: "timeout", error: "Stopped after 5s" };
    await setup(() => result);
    await click("Check");
    expect(screen.getByRole("log")).toHaveTextContent("Stopped after 5s");
    expect(screen.getByRole("status")).toHaveTextContent(
      "The tests didn't finish in time.",
    );
    expect(screen.getByRole("status")).not.toHaveTextContent("Stopped after");
    result = { status: "error", error: "NameError: x (line 2)" };
    await click("Check");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Your code stopped with an error, so the tests couldn't run.",
    );
    expect(screen.getByRole("status")).not.toHaveTextContent("NameError");
  });

  it("ignores a second Check while one is running, keeping its result", async () => {
    let finish: (() => void) | undefined;
    const { run } = await setup(
      (_, { onOutput }) =>
        new Promise<RunResult>((resolve) => {
          finish = () => {
            onOutput({
              stream: "stdout",
              text: results({ name: "one", passed: true }),
            });
            resolve({ status: "ok" });
          };
        }),
    );
    const button = screen.getByRole("button", { name: "Check" });
    // Two clicks before React re-renders.
    act(() => {
      fireEvent.click(button);
      fireEvent.click(button);
    });
    await waitFor(() => expect(finish).toBeDefined());
    await act(async () => finish!());
    expect(run).toHaveBeenCalledTimes(1);
    expect(screen.getByText("All tests passed!")).toBeInTheDocument();
  });

  it("keeps each language's Check separate", async () => {
    const finishes: Record<string, () => void> = {};
    await setup(
      (code, { onOutput }) =>
        new Promise<RunResult>((resolve) => {
          const lang = code.includes("_bytewise_run_tests") ? "py" : "js";
          finishes[lang] = () => {
            onOutput({
              stream: "stdout",
              text: results({ name: "one", passed: lang === "py" }),
            });
            resolve({ status: "ok" });
          };
        }),
    );
    await click("Check");
    expect(
      screen.getByRole("button", { name: "Checking…" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(finishes.py).toBeDefined());
    // Another code block on the page switches the language mid-Check.
    act(() => setCodeLanguage("javascript"));
    await screen.findByRole("textbox", { name: "JavaScript code" });
    await click("Check");
    await waitFor(() => expect(finishes.js).toBeDefined());
    // Python's Check finishing doesn't end JavaScript's.
    await act(async () => finishes.py());
    expect(
      screen.getByRole("button", { name: "Checking…" }),
    ).toBeInTheDocument();
    await act(async () => finishes.js());
    expect(screen.getByText("0 of 1 tests passed.")).toBeInTheDocument();
    act(() => setCodeLanguage("python"));
    expect(screen.getByText("All tests passed!")).toBeInTheDocument();
  });

  it("finishes a Check in a language the reader has switched away from", async () => {
    let finish: (() => void) | undefined;
    await setup(
      (_, { onOutput }) =>
        new Promise<RunResult>((resolve) => {
          finish = () => {
            onOutput({
              stream: "stdout",
              text: results({ name: "one", passed: true }),
            });
            resolve({ status: "ok" });
          };
        }),
    );
    await click("Check");
    await waitFor(() => expect(finish).toBeDefined());
    // The picker waits for the shown language's Check.
    expect(screen.getByRole("button", { name: "JavaScript" })).toBeDisabled();
    act(() => setCodeLanguage("javascript"));
    await screen.findByRole("textbox", { name: "JavaScript code" });
    // JavaScript isn't checking, so it and the picker are ready.
    expect(screen.getByRole("button", { name: "Check" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Python" })).toBeEnabled();
    await act(async () => finish!());
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    act(() => setCodeLanguage("python"));
    expect(screen.getByText("All tests passed!")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check" })).toBeEnabled();
  });

  it("runs only the reader's code on Run", async () => {
    const { run } = await setup((_, { onOutput }) => {
      onOutput({ stream: "stdout", text: "ran" });
      return { status: "error", error: "Oops" };
    });
    await click("Run");
    expect(run.mock.calls[0][0]).toBe("def f(): pass");
    expect(screen.getByRole("log")).toHaveTextContent("ran");
    expect(screen.getByRole("log")).toHaveTextContent("Oops");
  });

  it("checks the edited code in the chosen language, without tests for a syntax error", async () => {
    const { run } = await setup(() => ({ status: "ok" }));
    await click("JavaScript");
    const content = await screen.findByRole("textbox", {
      name: "JavaScript code",
    });
    const view = EditorView.findFromDOM(content as HTMLElement)!;
    act(() =>
      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: "function f( {",
        },
      }),
    );
    await click("Check");
    expect(createJsRunner).toHaveBeenCalled();
    expect(run.mock.calls[0][0]).toBe("function f( {");
    act(() =>
      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: "function f() { return 1; }",
        },
      }),
    );
    await click("Check");
    expect(run.mock.calls[1][0]).toContain("function f() { return 1; }\n;{");
  });

  it("reveals hints one at a time", async () => {
    await setup(() => ({ status: "ok" }));
    expect(screen.queryByText("First")).not.toBeInTheDocument();
    await click("Show a hint (1 of 2)");
    expect(screen.getByText("First")).toBeInTheDocument();
    expect(screen.queryByText("Second")).not.toBeInTheDocument();
    await click("Show another hint (2 of 2)");
    expect(screen.getByText("Second")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /hint/ }),
    ).not.toBeInTheDocument();
  });
});

describe("ExerciseClient attempts", () => {
  const passing: Script = (_, { onOutput }) => {
    onOutput({
      stream: "stdout",
      text: results({ name: "one", passed: true }),
    });
    return { status: "ok" };
  };

  async function setupInLesson(nextScript: Script) {
    script = nextScript;
    render(
      <>
        <ReaderGuard />
        <LessonIdProvider lessonId="l">
          <ExerciseClient id="ex" code={CODE} hints={[]} />
        </LessonIdProvider>
      </>,
    );
    return screen.findByRole("textbox", { name: "Python code" });
  }

  it("records each Check for a signed-in reader", async () => {
    session.userId = "a";
    await setupInLesson(passing);
    await click("Check");
    await waitFor(() =>
      expect(submitAttempt).toHaveBeenCalledWith(
        {
          kind: "exercise",
          lessonId: "l",
          itemId: "ex",
          contentHash: "py-hash",
          language: "python",
          code: "def f(): pass",
          passed: true,
        },
        "a",
      ),
    );
    script = () => ({ status: "error", error: "Boom" });
    await click("Check");
    await waitFor(() =>
      expect(submitAttempt).toHaveBeenLastCalledWith(
        expect.objectContaining({ passed: false }),
        "a",
      ),
    );
  });

  it("saves nothing for a signed-out reader", async () => {
    await setupInLesson(passing);
    await click("Check");
    expect(screen.getByText("All tests passed!")).toBeInTheDocument();
    expect(submitAttempt).not.toHaveBeenCalled();
  });

  it("shows why an attempt wasn't saved", async () => {
    session.userId = "a";
    submitAttempt.mockResolvedValueOnce({
      saved: false,
      error: "Too many attempts. Wait a minute and try again.",
    });
    await setupInLesson(passing);
    await click("Check");
    expect(
      await screen.findByText(
        "Too many attempts. Wait a minute and try again.",
      ),
    ).toBeInTheDocument();
  });

  it("restores the reader's latest code per language", async () => {
    fetchLatestCode.mockResolvedValueOnce({
      python: "saved py",
      javascript: "saved js",
    });
    const python = await setupInLesson(passing);
    await waitFor(() => expect(python).toHaveTextContent("saved py"));
    await click("JavaScript");
    expect(
      await screen.findByRole("textbox", { name: "JavaScript code" }),
    ).toHaveTextContent("saved js");
    // Reset still goes back to the starter.
    await click("Reset");
    expect(
      screen.getByRole("textbox", { name: "JavaScript code" }),
    ).toHaveTextContent("function f() {}");
  });

  it("doesn't overwrite an edit with saved code that arrives later", async () => {
    let restore: (
      saved: Partial<Record<CodeLanguage, string>>,
    ) => void = () => {};
    fetchLatestCode.mockReturnValueOnce(
      new Promise((resolve) => (restore = resolve)),
    );
    const python = await setupInLesson(passing);
    type(python, "mine = 1");
    await act(async () =>
      restore({ python: "saved py", javascript: "saved js" }),
    );
    expect(python).toHaveTextContent("mine = 1");
    await click("Run");
    expect(run.mock.calls.at(-1)?.[0]).toBe("mine = 1");
    // The language the reader hasn't edited still gets its saved code.
    await click("JavaScript");
    expect(
      await screen.findByRole("textbox", { name: "JavaScript code" }),
    ).toHaveTextContent("saved js");
  });

  describe("drafts", () => {
    const KEY = "bytewise:draft:l/ex/python";
    const stored = () => sessionStorage.getItem(KEY);
    const notice = () => screen.queryByText(/before logging in/);

    it("keeps a signed-out reader's code as they type, until a Reset", async () => {
      const box = await setupInLesson(passing);
      type(box, "mine = 1");
      expect(stored()).toBe("mine = 1");
      await click("Check");
      expect(stored()).toBe("mine = 1");
      await click("Reset");
      expect(stored()).toBeNull();
    });

    it("restores each language's draft", async () => {
      sessionStorage.setItem(KEY, "mine = 1");
      sessionStorage.setItem("bytewise:draft:l/ex/javascript", "mine()");
      const box = await setupInLesson(passing);
      await waitFor(() => expect(box).toHaveTextContent("mine = 1"));
      await click("Run");
      expect(run.mock.calls.at(-1)?.[0]).toBe("mine = 1");
      await click("JavaScript");
      expect(
        await screen.findByRole("textbox", { name: "JavaScript code" }),
      ).toHaveTextContent("mine()");
      expect(notice()).not.toBeInTheDocument();
    });

    it("doesn't keep a signed-in reader's edits or restored code", async () => {
      session.userId = "a";
      fetchLatestCode.mockResolvedValueOnce({ python: "saved py" });
      const box = await setupInLesson(passing);
      await waitFor(() => expect(box).toHaveTextContent("saved py"));
      expect(stored()).toBeNull();
      type(box, "mine = 1");
      expect(stored()).toBeNull();
    });

    it("shows a draft over saved code after logging in, until a Check saves it", async () => {
      session.userId = "a";
      sessionStorage.setItem(KEY, "mine = 1");
      fetchLatestCode.mockResolvedValueOnce({ python: "saved py" });
      const box = await setupInLesson(passing);
      await waitFor(() => expect(notice()).toBeInTheDocument());
      await waitFor(() => expect(box).toHaveTextContent("mine = 1"));
      type(box, "mine = 2");
      expect(stored()).toBe("mine = 2");

      submitAttempt.mockResolvedValueOnce({ saved: false, error: "Wait." });
      await click("Check");
      expect(await screen.findByText("Wait.")).toBeInTheDocument();
      expect(stored()).toBe("mine = 2");
      expect(notice()).toBeInTheDocument();

      await click("Check");
      await waitFor(() => expect(stored()).toBeNull());
      expect(notice()).not.toBeInTheDocument();
      expect(submitAttempt).toHaveBeenLastCalledWith(
        expect.objectContaining({ code: "mine = 2" }),
        "a",
      );
    });

    it.each(["saved py", CODE.python.starter])(
      "switches from the draft to saved code (%s)",
      async (saved) => {
        session.userId = "a";
        sessionStorage.setItem(KEY, "mine = 1");
        fetchLatestCode.mockResolvedValueOnce({ python: saved });
        await setupInLesson(passing);
        await waitFor(() => expect(notice()).toBeInTheDocument());
        await click("Use saved code instead");
        expect(
          await screen.findByRole("textbox", { name: "Python code" }),
        ).toHaveTextContent(saved);
        expect(stored()).toBeNull();
        expect(notice()).not.toBeInTheDocument();
        await click("Check");
        await waitFor(() =>
          expect(submitAttempt).toHaveBeenCalledWith(
            expect.objectContaining({ code: saved }),
            "a",
          ),
        );
      },
    );

    it("keeps the draft through an undo and redo after logging in", async () => {
      session.userId = "a";
      sessionStorage.setItem(KEY, "mine = 1");
      const box = await setupInLesson(passing);
      await waitFor(() => expect(box).toHaveTextContent("mine = 1"));
      const view = EditorView.findFromDOM(box)!;
      act(() => void undo(view));
      expect(box).toHaveTextContent(CODE.python.starter);
      act(() => void redo(view));
      expect(box).toHaveTextContent("mine = 1");
      expect(stored()).toBe("mine = 1");
    });

    it("can't switch to saved code during a Check", async () => {
      session.userId = "a";
      sessionStorage.setItem(KEY, "mine = 1");
      fetchLatestCode.mockResolvedValueOnce({ python: "saved py" });
      let finish = () => {};
      await setupInLesson(
        () =>
          new Promise((resolve) => {
            finish = () => resolve({ status: "ok" });
          }),
      );
      const useSaved = await screen.findByRole("button", {
        name: "Use saved code instead",
      });
      expect(useSaved).toBeEnabled();
      await click("Check");
      expect(useSaved).toBeDisabled();
      await act(async () => finish());
    });

    it("shows the draft when the saved code can't be loaded", async () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      session.userId = "a";
      sessionStorage.setItem(KEY, "mine = 1");
      fetchLatestCode.mockRejectedValueOnce(new Error("offline"));
      const box = await setupInLesson(passing);
      await waitFor(() => expect(box).toHaveTextContent("mine = 1"));
      expect(error).toHaveBeenCalled();
      error.mockRestore();
    });
  });

  describe("when another reader signs in", () => {
    const reload = vi.fn();
    beforeEach(() => vi.stubGlobal("location", { reload }));

    it("sends whose page it was, and reloads when the server refuses", async () => {
      session.userId = "a";
      await setupInLesson(passing);
      // Reader a logs out in another tab, and reader b logs in.
      session.userId = "b";
      await click("Check");
      await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
      expect(submitAttempt).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        "a",
      );
    });

    it("keeps a signed-out draft for them, then treats the page as theirs", async () => {
      await setupInLesson(passing);
      session.userId = "b";
      await click("Check");
      await waitFor(() => expect(submitAttempt).toHaveBeenCalledTimes(1));
      expect(reload).not.toHaveBeenCalled();
      // From then on the page belongs to b, so another reader gets a reload.
      session.userId = "c";
      await click("Check");
      await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
      expect(submitAttempt).toHaveBeenCalledTimes(2);
      expect(submitAttempt).toHaveBeenLastCalledWith(expect.anything(), "b");
    });
  });

  it("doesn't load or save outside a lesson", async () => {
    session.userId = "a";
    await setup(passing);
    await click("Check");
    expect(fetchLatestCode).not.toHaveBeenCalled();
    expect(submitAttempt).not.toHaveBeenCalled();
  });
});

describe("Exercise", () => {
  it("reads markers and hints from its children", async () => {
    render(
      <Exercise id="ex">
        <p>Prompt</p>
        <ExerciseCode language="python" kind="starter" code="py start" />
        <ExerciseCode
          language="python"
          kind="test"
          name="t"
          code="assert True"
        />
        <ExerciseCode language="javascript" kind="starter" code="js start" />
        <ExerciseCode
          language="javascript"
          kind="test"
          name="t"
          code="assert(true);"
        />
        <Hint>Only hint</Hint>
      </Exercise>,
    );
    expect(screen.getByText("Prompt")).toBeInTheDocument();
    expect(
      await screen.findByRole("textbox", { name: "Python code" }),
    ).toHaveTextContent("py start");
    expect(
      screen.getByRole("button", { name: "Show a hint (1 of 1)" }),
    ).toBeInTheDocument();
  });

  it("requires the remark plugin", () => {
    expect(() => render(<Exercise id="ex">text</Exercise>)).toThrow(
      "remark-exercise",
    );
  });
});
