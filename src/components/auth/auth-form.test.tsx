import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { logIn, signUp } from "@/lib/auth/actions";
import { AuthForm } from "./auth-form";

vi.mock("@/lib/auth/actions", () => ({
  logIn: vi.fn(),
  signUp: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(logIn).mockReset();
  vi.mocked(signUp).mockReset();
});

async function submit(email: string, password: string) {
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: email },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: password },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button"));
  });
}

it("passes next through to the action", async () => {
  vi.mocked(logIn).mockResolvedValue({});
  render(<AuthForm mode="login" next="/learn" />);
  await submit("ada@example.com", "secret");

  const formData = vi.mocked(logIn).mock.calls[0][1];
  expect(Object.fromEntries(formData)).toEqual({
    email: "ada@example.com",
    password: "secret",
    next: "/learn",
  });
});

it("shows field errors and keeps the email", async () => {
  vi.mocked(signUp).mockResolvedValue({
    email: "ada@example.com",
    fieldErrors: { password: "Use at least 8 characters." },
  });
  render(<AuthForm mode="signup" />);
  await submit("ada@example.com", "short");

  expect(await screen.findByText("Use at least 8 characters.")).toBeVisible();
  expect(screen.getByLabelText("Password")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  expect(screen.getByLabelText("Email")).toHaveValue("ada@example.com");
});

it("shows a form error as an alert", async () => {
  vi.mocked(logIn).mockResolvedValue({
    email: "ada@example.com",
    error: "Incorrect email or password.",
  });
  render(<AuthForm mode="login" />);
  await submit("ada@example.com", "wrong");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Incorrect email or password.",
  );
});

it("asks the user to check their email after signing up", async () => {
  vi.mocked(signUp).mockResolvedValue({
    email: "ada@example.com",
    checkEmail: true,
  });
  render(<AuthForm mode="signup" />);
  await submit("ada@example.com", "long enough");

  expect(await screen.findByRole("status")).toHaveTextContent(
    "we sent it a confirmation link",
  );
});

it("keeps next when switching between log in and sign up", () => {
  render(<AuthForm mode="login" next="/learn" />);
  expect(
    screen.getByRole("link", { name: "Create an account" }),
  ).toHaveAttribute("href", "/signup?next=%2Flearn");
});
