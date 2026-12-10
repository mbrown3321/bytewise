import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { savePreferredLanguage } from "@/lib/profile/actions";
import { fetchPreferredLanguage } from "@/lib/profile/client";
import { confirmReader } from "@/lib/profile/reader";
import { STORAGE_KEY } from "./code-language";
import { CodePanel, CodeTabs } from "./code-tabs";

// Signed out unless a test says otherwise.
vi.mock("@/lib/profile/client", () => ({
  fetchPreferredLanguage: vi.fn(),
}));
vi.mock("@/lib/profile/reader", () => ({ confirmReader: vi.fn() }));
vi.mock("@/lib/profile/actions", () => ({ savePreferredLanguage: vi.fn() }));

function example(name: string) {
  return (
    <CodeTabs>
      <CodePanel language="python" code={`print("${name}")`}>
        <pre>{`print("${name}")`}</pre>
        <pre>{`${name} (Python output)`}</pre>
      </CodePanel>
      <CodePanel language="javascript" code={`console.log("${name}");`}>
        <pre>{`console.log("${name}");`}</pre>
      </CodePanel>
    </CodeTabs>
  );
}

const visiblePanel = (container: HTMLElement = document.body) =>
  within(container)
    .getAllByRole("tabpanel")
    .filter((panel) => !panel.hidden);

beforeEach(() => {
  localStorage.clear();
  vi.mocked(fetchPreferredLanguage).mockResolvedValue(null);
  vi.mocked(savePreferredLanguage).mockResolvedValue();
  vi.mocked(confirmReader).mockResolvedValue(true);
  // jsdom doesn't implement scrolling.
  vi.spyOn(window, "scrollBy").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("CodeTabs", () => {
  it("renders accessible tabs with Python selected by default", () => {
    render(example("a"));
    const tablist = screen.getByRole("tablist", { name: "Code language" });
    const [python, js] = within(tablist).getAllByRole("tab");
    expect(python).toHaveTextContent("Python");
    expect(python).toHaveAttribute("aria-selected", "true");
    expect(python).toHaveAttribute("tabindex", "0");
    expect(js).toHaveTextContent("JavaScript");
    expect(js).toHaveAttribute("aria-selected", "false");
    expect(js).toHaveAttribute("tabindex", "-1");

    const panel = screen.getByRole("tabpanel", { name: "Python" });
    expect(python).toHaveAttribute("aria-controls", panel.id);
    expect(panel).toHaveTextContent('print("a")');
    expect(panel).toHaveTextContent("a (Python output)");
    expect(visiblePanel()).toEqual([panel]);
  });

  it("renders both panels in the server HTML, with the default shown", () => {
    const html = renderToString(example("a"));
    expect(html).toContain("print(&quot;a&quot;)");
    expect(html).toContain("console.log(&quot;a&quot;);");
    expect(html).toMatch(/role="tabpanel"[^>]*hidden/);
  });

  it("switches language on click and remembers it", () => {
    render(example("a"));
    fireEvent.click(screen.getByRole("tab", { name: "JavaScript" }));
    expect(screen.getByRole("tab", { name: "JavaScript" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(visiblePanel()[0]).toHaveTextContent('console.log("a");');
    expect(localStorage.getItem(STORAGE_KEY)).toBe("javascript");
  });

  it("switches every block on the page together", () => {
    const { container } = render(
      <>
        <div data-testid="first">{example("first")}</div>
        <div data-testid="second">{example("second")}</div>
      </>,
    );
    const first = screen.getByTestId("first");
    const second = screen.getByTestId("second");
    fireEvent.click(within(second).getByRole("tab", { name: "JavaScript" }));
    expect(visiblePanel(first)[0]).toHaveTextContent('console.log("first");');
    expect(visiblePanel(second)[0]).toHaveTextContent('console.log("second");');
    // Each block has its own ids.
    const ids = [...container.querySelectorAll("[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("starts with the remembered language", () => {
    localStorage.setItem(STORAGE_KEY, "javascript");
    render(example("a"));
    expect(screen.getByRole("tab", { name: "JavaScript" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("ignores an invalid stored value", () => {
    localStorage.setItem(STORAGE_KEY, "cobol");
    render(example("a"));
    expect(screen.getByRole("tab", { name: "Python" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("follows a choice made in another browser tab", () => {
    render(example("a"));
    act(() => {
      localStorage.setItem(STORAGE_KEY, "javascript");
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: STORAGE_KEY,
          newValue: "javascript",
        }),
      );
    });
    expect(visiblePanel()[0]).toHaveTextContent('console.log("a");');
  });

  it("still switches when the choice can't be saved", () => {
    const setItem = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("blocked");
      });
    render(example("a"));
    fireEvent.click(screen.getByRole("tab", { name: "JavaScript" }));
    expect(visiblePanel()[0]).toHaveTextContent('console.log("a");');
    // Put the shared state back for the other tests.
    setItem.mockRestore();
    fireEvent.click(screen.getByRole("tab", { name: "Python" }));
  });

  it("moves focus and selection with arrow keys, Home, and End", () => {
    render(example("a"));
    const python = screen.getByRole("tab", { name: "Python" });
    const js = screen.getByRole("tab", { name: "JavaScript" });
    python.focus();

    fireEvent.keyDown(python, { key: "ArrowRight" });
    expect(js).toHaveFocus();
    expect(js).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(js, { key: "ArrowRight" });
    expect(python).toHaveFocus();
    expect(python).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(python, { key: "ArrowLeft" });
    expect(js).toHaveFocus();

    fireEvent.keyDown(js, { key: "Home" });
    expect(python).toHaveFocus();
    fireEvent.keyDown(python, { key: "End" });
    expect(js).toHaveFocus();
    expect(visiblePanel()[0]).toHaveTextContent('console.log("a");');
  });

  it("leaves arrow keys with modifiers to the browser", () => {
    render(example("a"));
    const python = screen.getByRole("tab", { name: "Python" });
    python.focus();
    fireEvent.keyDown(python, { key: "ArrowRight", altKey: true });
    expect(python).toHaveFocus();
    expect(python).toHaveAttribute("aria-selected", "true");
  });

  it("rejects children that aren't code panels", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      render(
        <CodeTabs>
          <pre>x</pre>
        </CodeTabs>,
      ),
    ).toThrow(/remark-code-tabs/);
  });
});

describe("CodeTabs for signed-in readers", () => {
  it("uses the language saved in the profile", async () => {
    vi.mocked(fetchPreferredLanguage).mockResolvedValue("javascript");
    render(example("a"));
    await waitFor(() =>
      expect(visiblePanel()[0]).toHaveTextContent('console.log("a");'),
    );
    // Copied locally so the next page starts with it.
    expect(localStorage.getItem(STORAGE_KEY)).toBe("javascript");
  });

  it("keeps the local choice when the profile has none", async () => {
    localStorage.setItem(STORAGE_KEY, "javascript");
    render(example("a"));
    await waitFor(() => expect(fetchPreferredLanguage).toHaveBeenCalled());
    expect(visiblePanel()[0]).toHaveTextContent('console.log("a");');
  });

  it("saves a new choice to the profile", async () => {
    render(example("a"));
    fireEvent.click(screen.getByRole("tab", { name: "JavaScript" }));
    await waitFor(() =>
      expect(savePreferredLanguage).toHaveBeenCalledWith("javascript"),
    );
  });

  it("doesn't save unless the reader is confirmed", async () => {
    vi.mocked(confirmReader).mockResolvedValue(false);
    render(example("a"));
    fireEvent.click(screen.getByRole("tab", { name: "JavaScript" }));
    await waitFor(() => expect(confirmReader).toHaveBeenCalled());
    expect(savePreferredLanguage).not.toHaveBeenCalled();
  });

  it("retries a failed save instead of loading the older profile value", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(savePreferredLanguage).mockRejectedValueOnce(
      new Error("offline"),
    );
    vi.mocked(fetchPreferredLanguage).mockResolvedValue("python");
    const first = render(example("a"));
    fireEvent.click(screen.getByRole("tab", { name: "JavaScript" }));
    await waitFor(() => expect(savePreferredLanguage).toHaveBeenCalledTimes(1));
    first.unmount();
    vi.mocked(fetchPreferredLanguage).mockClear();

    // The next page with code tabs.
    render(example("b"));
    await waitFor(() => expect(savePreferredLanguage).toHaveBeenCalledTimes(2));
    expect(savePreferredLanguage).toHaveBeenLastCalledWith("javascript");
    expect(fetchPreferredLanguage).not.toHaveBeenCalled();
    expect(visiblePanel()[0]).toHaveTextContent('console.log("b");');
  });

  it("keeps a choice made while the profile loads", async () => {
    let resolve!: (language: "python") => void;
    vi.mocked(fetchPreferredLanguage).mockReturnValue(
      new Promise((r) => (resolve = r)),
    );
    render(example("a"));
    fireEvent.click(screen.getByRole("tab", { name: "JavaScript" }));
    await act(async () => resolve("python"));
    expect(visiblePanel()[0]).toHaveTextContent('console.log("a");');
  });

  it("still switches when saving to the profile fails", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    vi.mocked(savePreferredLanguage).mockRejectedValue(new Error("offline"));
    render(example("a"));
    fireEvent.click(screen.getByRole("tab", { name: "JavaScript" }));
    expect(visiblePanel()[0]).toHaveTextContent('console.log("a");');
    await waitFor(() => expect(consoleError).toHaveBeenCalled());
  });
});
