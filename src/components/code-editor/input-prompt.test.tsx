import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { InputPrompt, usePendingInput } from "./input-prompt";

describe("InputPrompt", () => {
  it("shows the prompt, takes focus, and submits on Enter", () => {
    const onSubmit = vi.fn();
    render(<InputPrompt prompt="Name: " onSubmit={onSubmit} />);
    const field = screen.getByLabelText("Name:");
    expect(field).toHaveFocus();
    fireEvent.change(field, { target: { value: "Ada" } });
    fireEvent.submit(field);
    expect(onSubmit).toHaveBeenCalledWith("Ada");
  });

  it("labels the field when the prompt is empty", () => {
    render(<InputPrompt prompt="" onSubmit={() => {}} />);
    expect(screen.getByLabelText("Program input")).toBeInTheDocument();
  });
});

describe("usePendingInput", () => {
  it("resolves onInput with the submitted answer", async () => {
    const { result } = renderHook(() => usePendingInput());
    let answer!: Promise<string>;
    act(() => {
      answer = result.current.onInput("Age? ");
    });
    expect(result.current.pending?.prompt).toBe("Age? ");
    act(() => result.current.pending!.onSubmit("42"));
    await expect(answer).resolves.toBe("42");
    expect(result.current.pending).toBeUndefined();
  });

  it("ignores a stale prompt's submit and replaces an unanswered prompt", async () => {
    const { result } = renderHook(() => usePendingInput());
    let first!: Promise<string>;
    act(() => {
      first = result.current.onInput("A? ");
    });
    const stale = result.current.pending!;
    act(() => stale.onSubmit("1"));
    let second!: Promise<string>;
    act(() => {
      second = result.current.onInput("B? ");
    });
    act(() => stale.onSubmit("again"));
    expect(result.current.pending?.prompt).toBe("B? ");
    await expect(first).resolves.toBe("1");

    let third!: Promise<string>;
    act(() => {
      third = result.current.onInput("C? ");
    });
    await expect(second).rejects.toThrow();
    act(() => result.current.pending!.onSubmit("3"));
    await expect(third).resolves.toBe("3");
  });

  it("rejects an unanswered prompt on clear", async () => {
    const { result } = renderHook(() => usePendingInput());
    let answer!: Promise<string>;
    act(() => {
      answer = result.current.onInput("");
    });
    act(() => result.current.clear());
    await expect(answer).rejects.toThrow();
    expect(result.current.pending).toBeUndefined();
  });
});
