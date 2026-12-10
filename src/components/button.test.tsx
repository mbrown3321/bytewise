import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { Button } from "./button";

it("doesn't submit a form by default", () => {
  render(<Button>Run</Button>);
  expect(screen.getByRole("button", { name: "Run" })).toHaveAttribute(
    "type",
    "button",
  );
});

it("passes on its props and adds layout classes to its own", () => {
  render(
    <Button type="submit" disabled className="w-full">
      Save
    </Button>,
  );
  const button = screen.getByRole("button", { name: "Save" });
  expect(button).toHaveAttribute("type", "submit");
  expect(button).toBeDisabled();
  expect(button).toHaveClass("w-full", "bg-accent");
});
