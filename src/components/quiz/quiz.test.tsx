import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LessonIdProvider } from "@/components/lesson-id";
import { resetReader } from "@/lib/profile/reader";
import { ReaderGuard } from "@/components/auth/reader-guard";
import type { AttemptInput, AttemptResult } from "@/lib/progress/attempts";
import { Explanation, Option, Question, Quiz } from "./quiz";

// The signed-in reader's id; undefined when signed out.
const session: { userId?: string } = {};
vi.mock("@/lib/profile/client", () => ({
  getSessionUserId: vi.fn(async () => session.userId),
}));
// Like the server, saves only for the signed-in reader's own page.
const submitAttempt = vi.fn(
  async (_input: AttemptInput, readerId: string): Promise<AttemptResult> => ({
    saved: readerId === session.userId,
  }),
);
vi.mock("@/lib/progress/actions", () => ({
  submitAttempt: (input: AttemptInput, readerId: string) =>
    submitAttempt(input, readerId),
}));
const fetchLatestAnswer = vi.fn<
  (...args: unknown[]) => Promise<number[] | undefined>
>(async () => undefined);
vi.mock("@/lib/quiz/client", () => ({
  fetchLatestAnswer: (...args: unknown[]) => fetchLatestAnswer(...args),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  resetReader();
  session.userId = "a";
});

function singleChoiceQuiz() {
  return (
    <Quiz>
      <Question id="q" keyHash="k">
        Which keyword blocks reassignment?
        <Option>let</Option>
        <Option correct>const</Option>
        <Option>var</Option>
        <Explanation>const bindings cannot be reassigned.</Explanation>
      </Question>
    </Quiz>
  );
}

function multiSelect() {
  return (
    <Question id="q" keyHash="k">
      Which values are falsy?
      <Option correct>0</Option>
      <Option correct>empty string</Option>
      <Option>the string zero</Option>
    </Question>
  );
}

const check = () =>
  fireEvent.click(screen.getByRole("button", { name: "Check answer" }));

describe("Quiz", () => {
  it("renders a labelled section", () => {
    render(singleChoiceQuiz());
    expect(screen.getByRole("region", { name: "Quiz" })).toBeInTheDocument();
  });

  it("takes a title as its accessible name", () => {
    render(<Quiz title="Variables quiz">{singleChoice("Prompt")}</Quiz>);
    expect(
      screen.getByRole("region", { name: "Variables quiz" }),
    ).toBeInTheDocument();
  });
});

describe("multiple-choice question", () => {
  it("renders a group named by the prompt, with radio buttons", () => {
    render(singleChoiceQuiz());
    const group = screen.getByRole("group", {
      name: "Which keyword blocks reassignment?",
    });
    expect(within(group).getAllByRole("radio")).toHaveLength(3);
    expect(within(group).queryByRole("checkbox")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Select all that apply."),
    ).not.toBeInTheDocument();
  });

  it("allows only one selection", () => {
    render(singleChoiceQuiz());
    fireEvent.click(screen.getByRole("radio", { name: "let" }));
    fireEvent.click(screen.getByRole("radio", { name: "const" }));
    expect(screen.getByRole("radio", { name: "let" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "const" })).toBeChecked();
  });

  it("can't be checked until an option is selected", () => {
    render(singleChoiceQuiz());
    const button = screen.getByRole("button", { name: "Check answer" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    check();
    expect(screen.queryByText("Not quite.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "let" }));
    expect(button).toHaveAttribute("aria-disabled", "false");
  });

  it("hides the explanation until the answer is checked", () => {
    render(singleChoiceQuiz());
    expect(
      screen.queryByText("const bindings cannot be reassigned."),
    ).not.toBeInTheDocument();
  });

  it("confirms a correct answer and shows the explanation", () => {
    render(singleChoiceQuiz());
    fireEvent.click(screen.getByRole("radio", { name: "const" }));
    check();

    const status = screen.getByText("Correct!").closest("[aria-live]");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent("const bindings cannot be reassigned.");
    expect(
      screen.getByRole("radio", { name: /const.*Correct answer/ }),
    ).toBeChecked();
  });

  it("flags a wrong answer and reveals the correct one", () => {
    render(singleChoiceQuiz());
    fireEvent.click(screen.getByRole("radio", { name: "var" }));
    check();

    expect(screen.getByText("Not quite.")).toBeInTheDocument();
    expect(
      screen.getByText("const bindings cannot be reassigned."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("radio", { name: /var.*Incorrect answer/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("radio", { name: /const.*Correct answer/ }),
    ).toBeInTheDocument();
    // Unselected wrong options stay unmarked.
    expect(screen.getByRole("radio", { name: "let" })).toBeInTheDocument();
  });

  it("locks the answer once checked without losing focus", () => {
    render(singleChoiceQuiz());
    const radio = screen.getByRole("radio", { name: "var" });
    fireEvent.click(radio);
    radio.focus();
    // Pressing Enter in a radio group submits the form.
    fireEvent.submit(radio.closest("form")!);

    expect(radio).toHaveFocus();
    for (const input of screen.getAllByRole("radio")) {
      expect(input).toHaveAttribute("aria-disabled", "true");
    }
    fireEvent.click(screen.getByRole("radio", { name: /^let/ }));
    expect(screen.getByRole("radio", { name: /^var/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /^let/ })).not.toBeChecked();
    expect(screen.getByText("Not quite.")).toBeInTheDocument();
  });

  it("resets", () => {
    render(singleChoiceQuiz());
    fireEvent.click(screen.getByRole("radio", { name: "var" }));
    check();
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));

    const radios = screen.getAllByRole("radio");
    for (const input of radios) {
      expect(input).toHaveAttribute("aria-disabled", "false");
      expect(input).not.toBeChecked();
    }
    expect(screen.queryByText("Not quite.")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Check answer" }),
    ).toHaveAttribute("aria-disabled", "true");
  });

  it("gives each question its own radio group", () => {
    render(
      <Quiz>
        {singleChoice("First")}
        {singleChoice("Second")}
      </Quiz>,
    );
    const [first, second] = screen.getAllByRole("group");
    fireEvent.click(within(first).getByRole("radio", { name: "a" }));
    fireEvent.click(within(second).getByRole("radio", { name: "b" }));
    expect(within(first).getByRole("radio", { name: "a" })).toBeChecked();
    expect(within(second).getByRole("radio", { name: "b" })).toBeChecked();
  });
});

function singleChoice(prompt: string) {
  return (
    <Question id="q" keyHash="k">
      {prompt}
      <Option correct>a</Option>
      <Option>b</Option>
    </Question>
  );
}

describe("multiple-select question", () => {
  it("uses checkboxes when several options are correct", () => {
    render(multiSelect());
    const group = screen.getByRole("group", { name: /Which values are falsy/ });
    expect(within(group).getAllByRole("checkbox")).toHaveLength(3);
    expect(within(group).getByText("Select all that apply.")).toBeVisible();
  });

  it("uses checkboxes when marked multiple, even with one correct option", () => {
    render(
      <Question id="q" keyHash="k" multiple>
        Pick the primes.
        <Option correct>2</Option>
        <Option>4</Option>
      </Question>,
    );
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
  });

  it("toggles each option independently", () => {
    render(multiSelect());
    const zero = screen.getByRole("checkbox", { name: "0" });
    const empty = screen.getByRole("checkbox", { name: "empty string" });
    fireEvent.click(zero);
    fireEvent.click(empty);
    expect(zero).toBeChecked();
    expect(empty).toBeChecked();
    fireEvent.click(zero);
    expect(zero).not.toBeChecked();
  });

  it("is correct only when exactly the correct options are selected", () => {
    render(multiSelect());
    fireEvent.click(screen.getByRole("checkbox", { name: "0" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "empty string" }));
    check();
    expect(screen.getByText("Correct!")).toBeInTheDocument();
  });

  it("is wrong when a correct option is missed", () => {
    render(multiSelect());
    fireEvent.click(screen.getByRole("checkbox", { name: "0" }));
    check();
    expect(screen.getByText("Not quite.")).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: /empty string.*Correct answer/ }),
    ).not.toBeChecked();
  });

  it("is wrong when an extra option is selected", () => {
    render(multiSelect());
    for (const box of screen.getAllByRole("checkbox")) fireEvent.click(box);
    check();
    expect(screen.getByText("Not quite.")).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: /the string zero.*Incorrect/ }),
    ).toBeInTheDocument();
  });
});

describe("authoring", () => {
  it("uses rich content in the prompt and options", () => {
    render(
      <Question id="q" keyHash="k">
        <p>
          What does <code>typeof null</code> return?
        </p>
        <Option correct>
          <code>&quot;object&quot;</code>
        </Option>
        <Option>
          <code>&quot;null&quot;</code>
        </Option>
      </Question>,
    );
    expect(
      screen.getByRole("group", { name: "What does typeof null return?" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: '"object"' })).toBeInTheDocument();
  });

  // The element shapes MDX produces, checked against @mdx-js/mdx 3 output.
  it("reads tags that MDX wrapped in the prompt's paragraph", () => {
    // Tags on consecutive lines after the prompt.
    render(
      <Question id="q" keyHash="k">
        <p>
          Which keyword blocks reassignment?{"\n"}
          <Option>let</Option>
          {"\n"}
          <Option correct>const</Option>
          {"\n"}
          <Explanation>Because.</Explanation>
        </p>
      </Question>,
    );
    const group = screen.getByRole("group", {
      name: "Which keyword blocks reassignment?",
    });
    expect(within(group).getAllByRole("radio")).toHaveLength(2);
    fireEvent.click(screen.getByRole("radio", { name: "const" }));
    check();
    expect(screen.getByText("Because.")).toBeInTheDocument();
  });

  it("reads tags separated by blank lines", () => {
    render(
      <Question id="q" keyHash="k">
        <p>Which keyword blocks reassignment?</p>
        <Option>let</Option>
        <Option correct>const</Option>
      </Question>,
    );
    expect(
      screen.getByRole("group", { name: "Which keyword blocks reassignment?" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(2);
  });

  it("reads tags inside fragments", () => {
    render(
      <Question id="q" keyHash="k">
        Prompt
        <>
          <Option correct>a</Option>
          <Option>b</Option>
        </>
      </Question>,
    );
    expect(screen.getAllByRole("radio")).toHaveLength(2);
  });

  it("works without an explanation", () => {
    render(multiSelect());
    fireEvent.click(screen.getByRole("checkbox", { name: "0" }));
    check();
    expect(screen.getByText("Not quite.").parentElement).toHaveTextContent(
      /^Not quite\.$/,
    );
  });

  const invalid: [string, ReactNode, string][] = [
    [
      "no keyHash",
      <Question key="q" id="q">
        Prompt
        <Option correct>a</Option>
        <Option>b</Option>
      </Question>,
      "needs a `keyHash`",
    ],
    [
      "no id",
      <Question key="q" keyHash="k">
        Prompt
        <Option correct>a</Option>
        <Option>b</Option>
      </Question>,
      "<Question> needs an `id`.",
    ],
    [
      "an <Option> outside a <Question>",
      <Option key="o">a</Option>,
      "<Option> must be",
    ],
    [
      "an <Explanation> outside a <Question>",
      <Explanation key="e">a</Explanation>,
      "<Explanation> must be",
    ],
  ];

  it.each(invalid)("rejects %s", (_name, element, message) => {
    // React logs caught render errors; keep the test output clean.
    const onError = (event: ErrorEvent) => event.preventDefault();
    window.addEventListener("error", onError);
    try {
      expect(() => render(<>{element}</>)).toThrow(message);
    } finally {
      window.removeEventListener("error", onError);
    }
  });
});

describe("saving answers", () => {
  const LESSON_ID = "l";
  const KEY_HASH = "k";
  const inLesson = (node: ReactNode) => (
    <>
      <ReaderGuard />
      <LessonIdProvider lessonId={LESSON_ID}>{node}</LessonIdProvider>
    </>
  );
  const answer = (option: string) => {
    fireEvent.click(screen.getByRole("radio", { name: option }));
    check();
  };

  it("saves each checked answer for a signed-in reader", async () => {
    render(inLesson(singleChoiceQuiz()));
    answer("let");
    await waitFor(() =>
      expect(submitAttempt).toHaveBeenCalledWith(
        {
          kind: "question",
          lessonId: LESSON_ID,
          itemId: "q",
          contentHash: KEY_HASH,
          selected: [0],
        },
        "a",
      ),
    );
  });

  it("saves nothing outside a lesson", async () => {
    render(singleChoiceQuiz());
    answer("const");
    expect(await screen.findByText("Correct!")).toBeInTheDocument();
    expect(fetchLatestAnswer).not.toHaveBeenCalled();
    expect(submitAttempt).not.toHaveBeenCalled();
  });

  it("saves nothing for a signed-out reader", async () => {
    session.userId = undefined;
    render(inLesson(singleChoiceQuiz()));
    answer("const");
    await waitFor(() => expect(fetchLatestAnswer).toHaveBeenCalled());
    expect(submitAttempt).not.toHaveBeenCalled();
  });

  it("reloads when the server refuses because another reader has signed in", async () => {
    render(inLesson(singleChoiceQuiz()));
    await waitFor(() => expect(fetchLatestAnswer).toHaveBeenCalled());
    session.userId = "b";
    const reload = vi.fn();
    vi.stubGlobal("location", { reload });
    answer("let");
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(submitAttempt).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      "a",
    );
  });

  it("says when an answer couldn't be saved", async () => {
    submitAttempt.mockResolvedValueOnce({
      saved: false,
      error: "Too many answers. Wait a minute and try again.",
    });
    render(inLesson(singleChoiceQuiz()));
    answer("let");
    expect(
      await screen.findByText("Too many answers. Wait a minute and try again."),
    ).toBeInTheDocument();
  });

  it("shows the reader's last answer when the lesson is reopened", async () => {
    fetchLatestAnswer.mockResolvedValueOnce([0]);
    render(inLesson(singleChoiceQuiz()));
    expect(await screen.findByText("Not quite.")).toBeInTheDocument();
    // Checked options' names include their mark, such as "Incorrect answer".
    expect(screen.getByRole("radio", { name: /^let/ })).toBeChecked();
    expect(fetchLatestAnswer).toHaveBeenCalledWith(LESSON_ID, "q", KEY_HASH);
    expect(submitAttempt).not.toHaveBeenCalled();
  });

  it("lets the reader correct a restored answer", async () => {
    fetchLatestAnswer.mockResolvedValueOnce([0]);
    render(inLesson(singleChoiceQuiz()));
    await screen.findByText("Not quite.");
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    answer("const");
    expect(await screen.findByText("Correct!")).toBeInTheDocument();
    await waitFor(() =>
      expect(submitAttempt).toHaveBeenCalledWith(
        expect.objectContaining({ selected: [1] }),
        "a",
      ),
    );
  });

  it("doesn't replace an answer the reader has started", async () => {
    let restore: (selected: number[]) => void = () => {};
    fetchLatestAnswer.mockReturnValueOnce(
      new Promise((resolve) => (restore = resolve)),
    );
    render(inLesson(singleChoiceQuiz()));
    fireEvent.click(screen.getByRole("radio", { name: "const" }));
    restore([0]);
    await waitFor(() => expect(fetchLatestAnswer).toHaveBeenCalled());
    expect(screen.getByRole("radio", { name: "const" })).toBeChecked();
    expect(screen.queryByText("Not quite.")).not.toBeInTheDocument();
  });
});
