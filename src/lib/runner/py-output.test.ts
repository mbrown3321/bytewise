import { describe, expect, it } from "vitest";
import { MAX_OUTPUT_LINES } from "./execute";
import { MAX_PARTIAL_CHARS, createOutput } from "./py-output";
import type { OutputLine } from "./types";

function setup() {
  const lines: OutputLine[] = [];
  return { lines, output: createOutput((line) => lines.push(line)) };
}

describe("createOutput", () => {
  it("emits one line per newline, joining chunks, per stream", () => {
    const { lines, output } = setup();
    output.write("stdout", "a");
    output.write("stderr", "oops\n");
    output.write("stdout", "b\n\nc");
    expect(lines).toEqual([
      { stream: "stderr", text: "oops" },
      { stream: "stdout", text: "ab" },
      { stream: "stdout", text: "" },
    ]);
    output.flush();
    expect(lines.at(-1)).toEqual({ stream: "stdout", text: "c" });
  });

  it("hands over an unfinished stdout line for an input() prompt", () => {
    const { lines, output } = setup();
    output.write("stdout", "Name: ");
    expect(output.takePartial()).toBe("Name: ");
    output.flush();
    expect(lines).toEqual([]);
  });

  it("shows a long unfinished line in pieces", () => {
    const { lines, output } = setup();
    output.write("stdout", ".".repeat(MAX_PARTIAL_CHARS * 2 + 5));
    expect(lines).toEqual([
      { stream: "stdout", text: ".".repeat(MAX_PARTIAL_CHARS) },
      { stream: "stdout", text: ".".repeat(MAX_PARTIAL_CHARS) },
    ]);
    expect(output.takePartial()).toBe(".....");
  });

  it("stops after the line limit and starts fresh after reset", () => {
    const { lines, output } = setup();
    output.write("stdout", "x\n".repeat(MAX_OUTPUT_LINES + 5));
    expect(lines).toHaveLength(MAX_OUTPUT_LINES + 1);
    expect(lines.at(-1)).toEqual({
      stream: "stderr",
      text: `Output stopped after ${MAX_OUTPUT_LINES} lines.`,
    });
    output.reset();
    output.write("stdout", "y\n");
    expect(lines.at(-1)).toEqual({ stream: "stdout", text: "y" });
  });
});
