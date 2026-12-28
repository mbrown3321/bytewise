import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { checkUsername, updateProfile } from "@/lib/profile/actions";
import { checkReader } from "@/lib/profile/reader";
import { CHECK_DELAY_MS, SettingsForm } from "./settings-form";

vi.mock("@/lib/profile/actions", () => ({
  checkUsername: vi.fn(),
  updateProfile: vi.fn(),
  savePreferredLanguage: vi.fn(),
}));

vi.mock("@/lib/profile/reader", () => ({
  checkReader: vi.fn(),
  recordReader: vi.fn(),
}));

const initial = {
  username: "ada-1815",
  display_name: "Ada",
  preferred_language: "",
  timezone: "Asia/Calcutta",
  leaderboard_opt_in: "",
};

const timezones = ["UTC", "America/Chicago"];

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(checkUsername).mockResolvedValue("available");
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

const usernameInput = () => screen.getByRole("textbox", { name: "Username" });

async function typeUsername(value: string) {
  fireEvent.change(usernameInput(), { target: { value } });
  await act(() => vi.advanceTimersByTimeAsync(CHECK_DELAY_MS));
}

it("fills in the current settings", () => {
  render(<SettingsForm readerId="a" initial={initial} timezones={timezones} />);
  expect(usernameInput()).toHaveValue("ada-1815");
  expect(screen.getByRole("textbox", { name: "Display name" })).toHaveValue(
    "Ada",
  );
  expect(screen.getByRole("combobox", { name: "Code language" })).toHaveValue(
    "",
  );
  // Kept even though the list doesn't have it.
  expect(screen.getByRole("combobox", { name: "Timezone" })).toHaveValue(
    "Asia/Calcutta",
  );
});

const leaderboardCheckbox = () =>
  screen.getByRole("checkbox", { name: "Show me on the weekly leaderboard" });

it("leaves the leaderboard off until the reader opts in", () => {
  render(<SettingsForm readerId="a" initial={initial} timezones={timezones} />);
  expect(leaderboardCheckbox()).not.toBeChecked();
  expect(leaderboardCheckbox()).toHaveAttribute("name", "leaderboard_opt_in");
  // Says what everyone will see.
  expect(leaderboardCheckbox()).toHaveAccessibleDescription(
    /username, display name, and weekly XP/,
  );
});

it("shows the leaderboard opt-in once saved", () => {
  render(
    <SettingsForm
      readerId="a"
      initial={{ ...initial, leaderboard_opt_in: "on" }}
      timezones={timezones}
    />,
  );
  expect(leaderboardCheckbox()).toBeChecked();
});

it("doesn't check the current username", async () => {
  render(<SettingsForm readerId="a" initial={initial} timezones={timezones} />);
  await typeUsername("ada-1815");
  expect(checkUsername).not.toHaveBeenCalled();
});

it("checks a new username after typing pauses", async () => {
  render(<SettingsForm readerId="a" initial={initial} timezones={timezones} />);
  fireEvent.change(usernameInput(), { target: { value: "ad" } });
  fireEvent.change(usernameInput(), { target: { value: "Ada-L" } });
  expect(screen.getByText("Checking…")).toBeInTheDocument();
  await act(() => vi.advanceTimersByTimeAsync(CHECK_DELAY_MS));
  expect(checkUsername).toHaveBeenCalledExactlyOnceWith("ada-l");
  expect(screen.getByText("Available.")).toBeInTheDocument();
  expect(usernameInput()).not.toHaveAttribute("aria-invalid");
});

it("says when a username is taken", async () => {
  vi.mocked(checkUsername).mockResolvedValue("taken");
  render(<SettingsForm readerId="a" initial={initial} timezones={timezones} />);
  await typeUsername("grace");
  expect(screen.getByText("That username is taken.")).toBeInTheDocument();
  expect(usernameInput()).toHaveAttribute("aria-invalid", "true");
});

it("explains the format without asking the server", async () => {
  render(<SettingsForm readerId="a" initial={initial} timezones={timezones} />);
  await typeUsername("bad name");
  expect(checkUsername).not.toHaveBeenCalled();
  expect(
    screen.getByText(/letters and digits, with single hyphens/),
  ).toBeInTheDocument();
});

it("shows errors from saving, and checks who's signed in", async () => {
  vi.mocked(updateProfile).mockResolvedValue({
    values: { ...initial, username: "grace" },
    fieldErrors: { username: "That username is taken." },
  });
  render(<SettingsForm readerId="a" initial={initial} timezones={timezones} />);
  await typeUsername("grace");
  await act(async () => {
    fireEvent.submit(usernameInput().closest("form")!);
  });
  expect(screen.getByText("That username is taken.")).toBeInTheDocument();
  expect(checkReader).toHaveBeenCalledOnce();
});

it("confirms a save and links to the profile", async () => {
  vi.mocked(updateProfile).mockResolvedValue({
    values: { ...initial, username: "grace" },
    saved: true,
  });
  render(<SettingsForm readerId="a" initial={initial} timezones={timezones} />);
  await typeUsername("grace");
  await act(async () => {
    fireEvent.submit(usernameInput().closest("form")!);
  });
  const sent = vi.mocked(updateProfile).mock.calls[0][1];
  expect(sent.get("readerId")).toBe("a");
  expect(checkReader).not.toHaveBeenCalled();
  expect(screen.getByRole("status")).toHaveTextContent("Settings saved.");
  expect(
    screen.getByRole("link", { name: "View your profile" }),
  ).toHaveAttribute("href", "/u/grace");
  // The saved username isn't checked again.
  expect(screen.queryByText("Available.")).not.toBeInTheDocument();
});

it("says when the check fails", async () => {
  vi.mocked(checkUsername).mockRejectedValue(new Error("offline"));
  render(<SettingsForm readerId="a" initial={initial} timezones={timezones} />);
  await typeUsername("grace");
  expect(screen.getByText(/Couldn't check this username/)).toBeInTheDocument();
});

it("remembers the saved username after a later failed submit", async () => {
  vi.mocked(updateProfile)
    .mockResolvedValueOnce({
      values: { ...initial, username: "grace" },
      saved: true,
    })
    .mockResolvedValueOnce({
      values: { ...initial, username: "grace", display_name: "x".repeat(51) },
      fieldErrors: { display_name: "Use at most 50 characters." },
    });
  render(<SettingsForm readerId="a" initial={initial} timezones={timezones} />);
  await typeUsername("grace");
  const form = usernameInput().closest("form")!;
  await act(async () => fireEvent.submit(form));
  await act(async () => fireEvent.submit(form));
  expect(
    screen.getByText(/Your profile is at \/u\/grace\./),
  ).toBeInTheDocument();
  expect(screen.queryByText("Checking…")).not.toBeInTheDocument();
});
