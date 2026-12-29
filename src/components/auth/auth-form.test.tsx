import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import {
  logIn,
  requestPasswordReset,
  signUp,
  updatePassword,
} from "@/lib/auth/actions";
import { checkReader } from "@/lib/profile/reader";
import { AuthForm } from "./auth-form";

vi.mock("@/lib/auth/actions", () => ({
  logIn: vi.fn(),
  signUp: vi.fn(),
  requestPasswordReset: vi.fn(),
  updatePassword: vi.fn(),
}));

vi.mock("@/lib/profile/reader", () => ({
  checkReader: vi.fn(),
  recordReader: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(checkReader).mockReset();
  vi.mocked(logIn).mockReset();
  vi.mocked(signUp).mockReset();
  vi.mocked(requestPasswordReset).mockReset();
  vi.mocked(updatePassword).mockReset();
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

it("links to the forgot password page from log in", () => {
  render(<AuthForm mode="login" />);
  expect(
    screen.getByRole("link", { name: "Forgot password?" }),
  ).toHaveAttribute("href", "/forgot-password");
});

it("asks only for the email to reset a password", async () => {
  vi.mocked(requestPasswordReset).mockResolvedValue({
    email: "ada@example.com",
    checkEmail: true,
  });
  render(<AuthForm mode="forgot" />);
  expect(screen.queryByLabelText("Password")).toBeNull();

  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "ada@example.com" },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button"));
  });

  expect(await screen.findByRole("status")).toHaveTextContent(
    "we sent it a link to reset your password",
  );
});

it("asks only for a new password after following a reset link", async () => {
  vi.mocked(updatePassword).mockResolvedValue({
    error: "Your reset link has expired. Request a new one to continue.",
  });
  render(<AuthForm mode="reset" />);
  expect(screen.queryByLabelText("Email")).toBeNull();
  const password = screen.getByLabelText("New password");
  expect(password).toHaveAttribute("autocomplete", "new-password");

  fireEvent.change(password, { target: { value: "long enough" } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button"));
  });

  expect(
    Object.fromEntries(vi.mocked(updatePassword).mock.calls[0][1]),
  ).toEqual({ password: "long enough" });
  expect(await screen.findByRole("alert")).toHaveTextContent("expired");
});

it("says whose password it sets, and checks they're still signed in if it fails", async () => {
  vi.mocked(updatePassword).mockResolvedValue({ error: "Not saved." });
  render(
    <AuthForm mode="reset" reader={{ id: "a", email: "ada@example.com" }} />,
  );
  expect(screen.getByText("ada@example.com")).toBeVisible();
  expect(checkReader).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("New password"), {
    target: { value: "a new password" },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Set password" }));
  });

  const formData = vi.mocked(updatePassword).mock.calls[0][1];
  expect(Object.fromEntries(formData)).toEqual({
    password: "a new password",
    readerId: "a",
  });
  expect(await screen.findByText("Not saved.")).toBeVisible();
  await waitFor(() => expect(checkReader).toHaveBeenCalledOnce());
});
