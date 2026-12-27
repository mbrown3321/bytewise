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

describe("createAnswerer with what the program printed", () => {
  it("doesn't take a line the program printed itself as an answer", () => {
    const answer = createAnswerer(
      ["Enter your name:", "Ada", "Hello, Ada"].join("\n"),
    );
    expect(answer("", "Enter your name:\n")).toBe("Ada");
  });

  it("reads an unfinished printed line as part of the prompt", () => {
    const answer = createAnswerer(["Hi", "Name: Ada", "Bye"].join("\n"));
    expect(answer("", "Hi\nName: ")).toBe("Ada");
  });
});
