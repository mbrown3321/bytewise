import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetSharedRunners } from "@/components/code-editor/use-code-run";
import type { Runner, RunOptions } from "@/lib/runner/types";
import { RunnablePanel } from "./runnable-panel";

// A fake runner: each run prints the code it got, unless a test holds it.
const runs: { code: string; options: RunOptions }[] = [];
let hold = false;
const fakeRunner = (): Runner => ({
  run: (code, options) => {
    runs.push({ code, options });
    options.onStatus?.("running");
    if (hold) {
      return new Promise((resolve) =>
        options.signal?.addEventListener("abort", () =>
          resolve({ status: "error", error: "Run cancelled" }),
        ),
      );
    }
    options.onOutput({ stream: "stdout", text: `ran ${code}` });
    return Promise.resolve({ status: "ok" });
  },
  dispose: disposeSpy,
});
const disposeSpy = vi.fn();
const createJsRunner = vi.fn(fakeRunner);
vi.mock("@/lib/runner/js-runner", () => ({
  createJsRunner: () => createJsRunner(),
}));
vi.mock("@/lib/runner/py-runner", () => ({ createPyRunner: fakeRunner }));

beforeEach(() => {
  runs.length = 0;
  hold = false;
  window.matchMedia = vi.fn(() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  resetSharedRunners();
  vi.clearAllMocks();
});

function panel(props: { typeAlong?: boolean; code?: string } = {}) {
  const code = props.code ?? 'console.log("hi");';
  return (
    <RunnablePanel
      language="javascript"
      code={code}
      program={<pre>{code}</pre>}
      outputs={[<pre key="out">hi</pre>]}
      typeAlong={props.typeAlong ?? false}
    />
  );
}

async function editor() {
  const content = await screen.findByRole("textbox", { name: "JavaScript code" });
  return EditorView.findFromDOM(content as HTMLElement)!;
}

const runButton = () => screen.getByRole("button", { name: "Run" });

describe("RunnablePanel", () => {
  it("shows the highlighted code and output until the reader runs it", () => {
    render(panel());
    expect(screen.getByText('console.log("hi");').tagName).toBe("PRE");
    expect(screen.getByText("hi")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(createJsRunner).not.toHaveBeenCalled();
  });

  it("runs the code in an editor, with the output in a console", async () => {
    render(panel());
    fireEvent.click(runButton());
    const view = await editor();
    expect(view.state.doc.toString()).toBe('console.log("hi");');
    expect(await screen.findByText('ran console.log("hi");')).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Finished.");
    expect(screen.getByText("Expected output")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "JavaScript editor" })).toHaveFocus();

    // Edits run too.
    act(() => view.dispatch({ changes: { from: 0, insert: "// x\n" } }));
    fireEvent.click(runButton());
    await waitFor(() => expect(runs.at(-1)?.code).toBe('// x\nconsole.log("hi");'));
  });

  it("stops a run with Stop and allows one run at a time", async () => {
    hold = true;
    render(panel());
    fireEvent.click(runButton());
    await screen.findByRole("button", { name: "Stop" });
    expect(screen.getByRole("button", { name: "Running…" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Running…");
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Stopped."),
    );
    expect(runs).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
  });

  it("shares one runner per language and disposes it with the last block", async () => {
    const { unmount } = render(
      <>
        {panel()}
        {panel({ code: "2" })}
      </>,
    );
    for (const button of screen.getAllByRole("button", { name: "Run" })) {
      fireEvent.click(button);
    }
    await waitFor(() => expect(runs).toHaveLength(2));
    expect(createJsRunner).toHaveBeenCalledTimes(1);

    // Kept for a while, so the next lesson page reuses it.
    vi.useFakeTimers();
    try {
      unmount();
      const next = render(panel());
      vi.advanceTimersByTime(60_000);
      expect(disposeSpy).not.toHaveBeenCalled();
      next.unmount();
      vi.advanceTimersByTime(60_000);
    } finally {
      vi.useRealTimers();
    }
    await waitFor(() => expect(disposeSpy).toHaveBeenCalledTimes(1));
  });

  describe("type-along", () => {
    it("starts empty with Run off until the typed code matches", async () => {
      render(panel({ typeAlong: true, code: "a\nb" }));
      fireEvent.click(screen.getByRole("button", { name: "Type it yourself" }));
      const view = await editor();
      expect(view.state.doc.toString()).toBe("");
      // The target shows faintly.
      expect(document.querySelector(".cm-ghost")).toHaveTextContent("a b");
      expect(runButton()).toBeDisabled();

      act(() => view.dispatch({ changes: { from: 0, insert: "a\nb  " } }));
      expect(runButton()).toBeEnabled();
      expect(screen.getByRole("status")).toHaveTextContent("Your code matches.");
      fireEvent.click(runButton());
      await waitFor(() => expect(runs.at(-1)?.code).toBe("a\nb  "));
      // Once matched, the reader may change the code and still run it.
      act(() => view.dispatch({ changes: { from: 0, insert: "z" } }));
      expect(runButton()).toBeEnabled();
      expect(document.querySelector(".cm-ghost")).toBeNull();
    });

    it("types literally: no auto-closed brackets", async () => {
      render(panel({ typeAlong: true, code: "f(1)" }));
      fireEvent.click(screen.getByRole("button", { name: "Type it yourself" }));
      const view = await editor();
      const handled = view.state
        .languageDataAt<{ brackets: string[] }>("closeBrackets", 0)[0];
      expect(handled?.brackets).toEqual([]);
    });

    it("blocks pasting", async () => {
      render(panel({ typeAlong: true }));
      fireEvent.click(screen.getByRole("button", { name: "Type it yourself" }));
      const view = await editor();
      act(() =>
        view.dispatch({
          changes: { from: 0, insert: 'console.log("hi");' },
          userEvent: "input.paste",
        }),
      );
      expect(view.state.doc.toString()).toBe("");
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent("Pasting is off"),
      );
      expect(runButton()).toBeDisabled();
    });

    it("reveals the code with Skip", async () => {
      render(panel({ typeAlong: true }));
      fireEvent.click(screen.getByRole("button", { name: "Type it yourself" }));
      const view = await editor();
      fireEvent.click(screen.getByRole("button", { name: "Skip" }));
      await waitFor(() =>
        expect(view.state.doc.toString()).toBe('console.log("hi");'),
      );
      expect(runButton()).toBeEnabled();
      expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
      // Pasting works again once the code is revealed.
      act(() =>
        view.dispatch({ changes: { from: 0, insert: "x" }, userEvent: "input.paste" }),
      );
      expect(view.state.doc.toString()).toBe('xconsole.log("hi");');
    });
  });
});
