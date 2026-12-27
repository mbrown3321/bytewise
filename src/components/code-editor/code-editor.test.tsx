import { act, fireEvent, render, screen } from "@testing-library/react";
import { completionStatus, startCompletion } from "@codemirror/autocomplete";
import { EditorView } from "@codemirror/view";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CodeEditor } from "./code-editor";
import { CodeEditorClient } from "./code-editor-client";
import { ConsolePanel } from "./console-panel";

// jsdom has no matchMedia. Start in light mode; tests flip it with `change`.
let dark = false;
let onSchemeChange: (() => void) | undefined;
beforeEach(() => {
  dark = false;
  window.matchMedia = vi.fn(() => ({
    get matches() {
      return dark;
    },
    addEventListener: (_: string, listener: () => void) => {
      onSchemeChange = listener;
    },
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});

function editorView() {
  const content = screen.getByRole("textbox");
  const view = EditorView.findFromDOM(content as HTMLElement);
  if (!view) throw new Error("no editor");
  return view;
}

function type(text: string) {
  const view = editorView();
  view.dispatch({ changes: { from: view.state.doc.length, insert: text } });
}

describe("CodeEditorClient", () => {
  it("shows the initial code with a language label", () => {
    render(
      <CodeEditorClient
        language="python"
        initialCode="print(1)"
        onRun={() => {}}
      />,
    );
    const content = screen.getByRole("textbox", { name: "Python code" });
    expect(content).toHaveTextContent("print(1)");
  });

  it("passes the edited code to onRun", () => {
    const onRun = vi.fn();
    render(
      <CodeEditorClient language="javascript" initialCode="a" onRun={onRun} />,
    );
    type("b");
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(onRun).toHaveBeenCalledWith("ab");
  });

  it("runs on Mod-Enter", () => {
    const onRun = vi.fn();
    render(
      <CodeEditorClient language="javascript" initialCode="x" onRun={onRun} />,
    );
    const content = screen.getByRole("textbox");
    // jsdom isn't a Mac, so Mod is Ctrl.
    fireEvent.keyDown(content, { key: "Enter", ctrlKey: true });
    expect(onRun).toHaveBeenCalledTimes(1);
    expect(onRun).toHaveBeenCalledWith("x");
  });

  it("opens suggestions only on request, so they don't cover the buttons", () => {
    render(
      <CodeEditorClient language="python" initialCode="" onRun={() => {}} />,
    );
    const view = editorView();
    view.dispatch({
      changes: { from: 0, insert: "T" },
      selection: { anchor: 1 },
      userEvent: "input.type",
    });
    expect(completionStatus(view.state)).toBeNull();
    startCompletion(view);
    expect(completionStatus(view.state)).toBe("pending");
  });

  it("follows the site's light and dark mode", () => {
    render(
      <CodeEditorClient language="python" initialCode="" onRun={() => {}} />,
    );
    const root = editorView().dom;
    expect(root.ownerDocument.querySelector(".cm-editor")).toBe(root);
    const lightClasses = root.className;
    dark = true;
    act(() => onSchemeChange?.());
    expect(root.className).not.toBe(lightClasses);
  });

  it("indents with Tab", () => {
    render(
      <CodeEditorClient language="python" initialCode="" onRun={() => {}} />,
    );
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Tab" });
    expect(editorView().state.doc.toString()).toMatch(/^\s+$/);
  });

  it("reports every edit, including Reset, to onChange", () => {
    const onChange = vi.fn();
    render(
      <CodeEditorClient
        language="python"
        initialCode="a"
        onRun={() => {}}
        onChange={onChange}
      />,
    );
    type("b");
    expect(onChange).toHaveBeenLastCalledWith("ab");
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(onChange).toHaveBeenLastCalledWith("a");
  });

  it("resets to the initial code", () => {
    render(
      <CodeEditorClient language="python" initialCode="a" onRun={() => {}} />,
    );
    type("bc");
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(editorView().state.doc.toString()).toBe("a");
  });

  it("swaps in new initial code without rebuilding the editor", () => {
    const { rerender } = render(
      <CodeEditorClient language="python" initialCode="a" onRun={() => {}} />,
    );
    const view = editorView();
    rerender(
      <CodeEditorClient language="python" initialCode="b" onRun={() => {}} />,
    );
    expect(editorView()).toBe(view);
    expect(view.state.doc.toString()).toBe("b");
  });

  it("disables Run while running", () => {
    const onRun = vi.fn();
    render(
      <CodeEditorClient
        language="python"
        initialCode=""
        onRun={onRun}
        running
      />,
    );
    const button = screen.getByRole("button", { name: "Running…" });
    expect(button).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("textbox"), {
      key: "Enter",
      ctrlKey: true,
    });
    expect(onRun).not.toHaveBeenCalled();
  });
});

describe("CodeEditor", () => {
  it("loads the editor lazily", async () => {
    render(<CodeEditor language="python" initialCode="1" onRun={() => {}} />);
    expect(
      await screen.findByRole("textbox", { name: "Python code" }),
    ).toBeInTheDocument();
  });
});

describe("ConsolePanel", () => {
  it("shows stdout and stderr lines", () => {
    render(
      <ConsolePanel
        lines={[
          { stream: "stdout", text: "hello" },
          { stream: "stderr", text: "oops" },
        ]}
        onClear={() => {}}
      />,
    );
    expect(screen.getByText("hello")).not.toHaveClass("text-danger");
    expect(screen.getByText("oops")).toHaveClass("text-danger");
  });

  it("clears, and disables Clear when empty", () => {
    const onClear = vi.fn();
    const { rerender } = render(
      <ConsolePanel
        lines={[{ stream: "stdout", text: "x" }]}
        onClear={onClear}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(onClear).toHaveBeenCalled();
    rerender(<ConsolePanel lines={[]} onClear={onClear} />);
    expect(screen.getByRole("button", { name: "Clear" })).toBeDisabled();
  });

  it("follows the output when the log is resized, e.g. shown again", () => {
    let resized = () => {};
    let observed: Element | undefined;
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe(element: Element) {
          observed = element;
        }
        disconnect() {}
      },
    );
    render(
      <ConsolePanel
        lines={[{ stream: "stdout", text: "x" }]}
        onClear={() => {}}
      />,
    );
    const log = screen.getByRole("log");
    expect(observed).toBe(log);
    Object.defineProperty(log, "scrollHeight", { value: 500 });
    // A hidden log's scroll position is lost.
    log.scrollTop = 0;
    resized();
    expect(log.scrollTop).toBe(500);
    vi.unstubAllGlobals();
  });

  it("renders extra content after the output", () => {
    render(
      <ConsolePanel lines={[]} onClear={() => {}}>
        <input aria-label="Program input" />
      </ConsolePanel>,
    );
    expect(
      screen.getByRole("log").querySelector("input[aria-label]"),
    ).toBeInTheDocument();
  });
});
