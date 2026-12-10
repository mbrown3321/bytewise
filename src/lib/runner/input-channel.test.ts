import { describe, expect, it } from "vitest";
import {
  INPUT_BUFFER_BYTES,
  createInputBuffer,
  waitForInput,
  writeInput,
} from "./input-channel";

describe("input channel", () => {
  it("passes an answer through and resets for the next one", () => {
    const buffer = createInputBuffer();
    writeInput(buffer, "Ada Lovelace 🚀");
    expect(waitForInput(buffer)).toBe("Ada Lovelace 🚀");
    writeInput(buffer, "");
    expect(waitForInput(buffer)).toBe("");
  });

  it("returns null when the answer is refused", () => {
    const buffer = createInputBuffer();
    writeInput(buffer, null);
    expect(waitForInput(buffer)).toBeNull();
  });

  it("cuts an answer that doesn't fit at a character boundary", () => {
    const buffer = createInputBuffer();
    writeInput(buffer, "é".repeat(INPUT_BUFFER_BYTES));
    expect(waitForInput(buffer)).toBe("é".repeat(INPUT_BUFFER_BYTES / 2));
  });
});
