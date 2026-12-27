import { describe, expect, it } from "vitest";
import { createAnswerer } from "./answers";

describe("createAnswerer", () => {
  it("answers each prompt from the line that starts with it, in order", () => {
    const answer = createAnswerer(
      ["Name: Ada", "Hello, Ada", "Name: Grace", "Age: 36"].join("\n"),
    );
    expect(answer("Name: ")).toBe("Ada");
    expect(answer("Name: ")).toBe("Grace");
    expect(answer("Age: ")).toBe("36");
    expect(answer("Name: ")).toBeUndefined();
  });

  it("reads a line that's only the prompt as an empty answer", () => {
    const answer = createAnswerer("Name: \nBye");
    expect(answer("Name: ")).toBe("");
  });

  it("gives an empty prompt the next line with text", () => {
    const answer = createAnswerer(["", "42", "done"].join("\n"));
    expect(answer("")).toBe("42");
  });
});
