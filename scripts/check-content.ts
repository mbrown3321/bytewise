// npm run check:content [lesson.mdx ...]
//
// Runs the code in every lesson (or only the given .mdx files): each
// <CodeTabs> example in both languages, compared with the output the lesson
// shows, and each <Exercise> against its hidden tests, where the starter code
// must fail and the solution in solutions/ must pass. Python runs in Pyodide
// with the site's harness, JavaScript in Node with the site's console
// formatting. Exits with 1 if anything fails, naming the file and line.
import fs from "node:fs";
import path from "node:path";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import {
  createJavaScriptRunner,
  type JavaScriptRunner,
} from "@/lib/content/check/javascript";
import {
  createPythonRunner,
  type PythonRunner,
} from "@/lib/content/check/python";
import {
  CODE_LANGUAGE_LABELS,
  CODE_LANGUAGES,
  type CodeLanguage,
} from "@/lib/content/code-languages";
import { readLessonCode, type ExerciseCode } from "@/lib/content/lesson-code";
import { loadTracks } from "@/lib/content/loader";
import {
  buildTestProgram,
  isCompleteReport,
  parseResultLine,
  type TestCase,
  type TestResult,
} from "@/lib/exercise/harness";

const ROOT = path.resolve(import.meta.dirname, "..");
const CONTENT = path.join(ROOT, "content");
/** Exercise solutions, `<exercise id>.py` and `.js`. Not shipped to readers. */
const SOLUTIONS = path.join(ROOT, "solutions");
const EXTENSIONS: Record<CodeLanguage, string> = {
  python: "py",
  javascript: "js",
};
/** A solution starting with this line replaces the starter instead of following it. */
const REPLACE = /^(#|\/\/) replace\n/;

const indent = (text: string) =>
  text
    .split("\n")
    .map((line) => `    | ${line}`)
    .join("\n");

/** A path as the reader of the report would type it. */
const display = (file: string) => {
  const relative = path.relative(ROOT, file);
  return relative.startsWith("..") ? file : relative;
};

function allLessonFiles(): string[] {
  return loadTracks(CONTENT).flatMap((track) =>
    track.modules.flatMap((mod) =>
      mod.lessons.map((lesson) => path.join(CONTENT, lesson.file)),
    ),
  );
}

class Checker {
  readonly failures: string[] = [];
  readonly skipped: string[] = [];
  examples = 0;
  exercises = 0;

  // Not parameter properties, which Node can't strip.
  private readonly py: PythonRunner;
  private readonly js: JavaScriptRunner;

  constructor(py: PythonRunner, js: JavaScriptRunner) {
    this.py = py;
    this.js = js;
  }

  /**
   * Checks one lesson and returns its exercise ids, or undefined if the
   * lesson can't be read.
   */
  checkLesson(file: string): string[] | undefined {
    const name = display(file);
    let lesson;
    try {
      lesson = readLessonCode(fs.readFileSync(file, "utf8"), name);
    } catch (error) {
      this.failures.push(error instanceof Error ? error.message : `${error}`);
      return undefined;
    }
    for (const example of lesson.examples) {
      this.examples++;
      for (const language of CODE_LANGUAGES) {
        const where = `${name}:${example.line}`;
        const label = CODE_LANGUAGE_LABELS[language];
        const expected = example.expected[language];
        if (expected === undefined) {
          this.skipped.push(`${where}: ${label}`);
          continue;
        }
        const code = example.code[language];
        const output = (
          language === "python"
            ? this.py.run(code, expected)
            : this.js.run(code, expected)
        ).replace(/\n$/, ""); // A fence's text doesn't end with a newline.
        if (output !== expected)
          this.failures.push(
            `${where}: the ${label} example's output differs.\n  Expected:\n${indent(expected)}\n  Got:\n${indent(output)}`,
          );
      }
    }
    for (const exercise of lesson.exercises) {
      this.exercises++;
      this.checkExercise(`${name}:${exercise.line}`, exercise);
    }
    return lesson.exercises.map((exercise) => exercise.id);
  }

  private checkExercise(where: string, exercise: ExerciseCode) {
    for (const language of CODE_LANGUAGES) {
      const label = `the ${CODE_LANGUAGE_LABELS[language]} exercise "${exercise.id}"`;
      const starter = exercise.starter[language];
      if (this.runTests(language, starter, exercise.tests[language]).passed)
        this.failures.push(
          `${where}: ${label} passes with just its starter code.`,
        );

      const file = `solutions/${exercise.id}.${EXTENSIONS[language]}`;
      const solution = path.join(ROOT, file);
      if (!fs.existsSync(solution)) {
        this.failures.push(`${where}: ${label} has no solution in ${file}.`);
        continue;
      }
      const source = fs.readFileSync(solution, "utf8");
      const code = REPLACE.test(source) ? source : `${starter}\n${source}`;
      const result = this.runTests(language, code, exercise.tests[language]);
      if (!result.passed)
        this.failures.push(
          `${where}: ${label} fails with ${file}:\n${indent(result.report)}`,
        );
    }
  }

  /** Whether `code` passes every one of `tests`, and if not, why. */
  private runTests(language: CodeLanguage, code: string, tests: TestCase[]) {
    const program = buildTestProgram(language, code, tests);
    const output =
      language === "python"
        ? this.py.run(program)
        : this.js.run(program, "", { async: true });
    const results: TestResult[] = [];
    const printed: string[] = [];
    for (const line of output.replace(/\n$/, "").split("\n")) {
      const { output: text, result } = parseResultLine(line);
      if (result) results.push(result);
      if (text !== undefined) printed.push(text);
    }
    const failed = results.filter((result) => !result.passed);
    const complete = isCompleteReport(tests, results);
    const passed = complete && failed.length === 0;
    // Without every result, the program stopped early: show what it printed.
    const report = complete
      ? failed.map((test) => `${test.name}: ${test.message}`).join("\n")
      : `${results.length} of ${tests.length} tests ran. The program printed:\n${printed.join("\n")}`;
    return { passed, report };
  }
}

async function main(args: string[]): Promise<boolean> {
  const files = args.length
    ? args.map((file) => path.resolve(file))
    : allLessonFiles();
  const js = createJavaScriptRunner();
  const py = await createPythonRunner();
  const checker = new Checker(py, js);
  const { failures } = checker;
  // Solutions are found by exercise id, so ids must be unique across lessons.
  const exerciseIds = new Map<string, string>();
  let allRead = true;

  try {
    for (const file of files) {
      const before = failures.length;
      const ids = checker.checkLesson(file);
      if (!ids) allRead = false;
      for (const id of ids ?? []) {
        const other = exerciseIds.get(id);
        if (other)
          failures.push(
            `${display(file)}: the exercise id "${id}" is also used in ${other}. Solutions are found by id, so ids must be unique across lessons.`,
          );
        exerciseIds.set(id, display(file));
      }
      console.log(`${failures.length > before ? "✗" : "✓"} ${display(file)}`);
    }
  } finally {
    js.dispose();
    py.dispose();
  }

  // Only when every lesson was checked, and read, can a solution be known to
  // be unused.
  if (!args.length && allRead) {
    for (const entry of fs.readdirSync(SOLUTIONS)) {
      // Skips hidden files (.DS_Store) and any that aren't solutions.
      const id = /^([^.].*)\.(py|js)$/.exec(entry)?.[1];
      if (id === undefined) continue;
      if (!exerciseIds.has(id))
        failures.push(`solutions/${entry}: no lesson has an exercise "${id}".`);
    }
  }

  if (checker.skipped.length)
    console.log(
      `\nSkipped, with no expected output:\n  ${checker.skipped.join("\n  ")}`,
    );
  console.log(
    `\nChecked ${checker.examples} examples and ${checker.exercises} exercises in ${files.length} lessons.`,
  );
  if (failures.length) {
    console.log(`\n${failures.join("\n\n")}`);
    console.log(`\n${failures.length} problem(s) found.`);
  }
  return failures.length === 0;
}

if (isMainThread) {
  // Pyodide needs a bigger stack than Node gives by default (browsers give
  // more) to free a deeply nested object, so the checks run in a worker.
  const worker = new Worker(new URL(import.meta.url), {
    argv: process.argv.slice(2),
    resourceLimits: { stackSizeMb: 64 },
  });
  process.exitCode = 1;
  worker.on("message", (ok: boolean) => {
    process.exitCode = ok ? 0 : 1;
  });
  worker.on("error", (error) => {
    console.error(error);
    process.exitCode = 1;
  });
} else {
  parentPort!.postMessage(await main(process.argv.slice(2)));
}
