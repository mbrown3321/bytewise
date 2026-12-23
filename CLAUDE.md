@AGENTS.md

# Bytewise

An educational site that teaches CS and software development fundamentals. The full design (stack, data model, trade-offs) is in the Linear project description for **Bytewise** (team `MAT`).

## Why

With everyone using AI for their development workflows, it's easy to let fundamentals slide. The goal of this project is to provide a simple and efficient way to either learn or brush up on the fundamental concepts that all software development is built on.

## Workflow

- Linear is the task tracker and scratchpad. Pick up the next issue in the active milestone. Record notes and decisions as issue comments.
- Keep each change small enough to ship in a day. A steady daily commit history is a project goal.
- Work one ticket at a time. For each ticket:
  1. Move the Linear issue to In Progress.
  2. Implement it with tests, then run `npm run lint`, `npm run format:check`, `npm run typecheck`, and `npm test`.
  3. Run `/simplify` on the changes, then re-run the checks.
  4. Run `/code-review` in a fresh subagent, never in the session that wrote the code, so the reviewer isn't biased by the author's reasoning. Give it only the diff, the Linear ticket's description, and this file. Fix real findings, note dismissed ones with a reason, and re-run the checks.
  5. Commit locally. Start the message with the issue key: `MAT-96: load lessons from content/`. Don't push.
  6. Hand off for review: the `hunk show` command, a summary of the changes, the review findings, and how to verify.
  7. Push only after the user approves, confirm CI passes, then mark the Linear issue Done.
- The user may edit files during review. Treat those edits as intentional, never discard them, and fold them in before pushing.
- CI (`.github/workflows/ci.yml`) runs lint, `format:check`, typecheck, tests, and `npm run build` on every push and PR, and the E2E tests in a separate `e2e` job.
- Tests live next to the code they cover as `*.test.ts(x)` under `src/`. Vitest can't render async Server Components; cover those with E2E tests.
- E2E tests are Playwright specs in `e2e/*.spec.ts`. `npm run test:e2e` builds the app, serves it on port 3100 and runs them in Chromium (run `npx playwright install chromium` once first). They run signed out, so they don't need Supabase running. Use accessible locators (roles and names) and take expected values from `content/` where you can (`e2e/lesson.ts`). They're too slow for the commit hook, so run them yourself before committing changes to pages or components.
  - Playwright's test agents are in `.claude/agents/`, with their MCP server in `.mcp.json`: the planner explores the app from `e2e/seed.spec.ts` and writes a test plan, the generator turns a plan into specs, and the healer fixes failing specs. The healer is edited to report app bugs rather than skip tests or weaken checks; `npx playwright init-agents --loop=claude` overwrites it.

### Hooks (`.claude/settings.json`)

- `guard-git.sh` (PreToolUse, Bash): `git commit` runs lint, `format:check`, typecheck, and tests first and is blocked if any fail. The checks run in the repository being committed to (the session's cwd, followed through any `cd <dir>` before the commit and `git -C <dir>`; a target the hook can't resolve, like a shell variable, blocks the commit), so commits in agent worktrees under `.claude/worktrees/` are checked too; a worktree without `node_modules` is blocked until you run `npm ci` there. The checks cover the whole working tree, unstaged changes included. `git push` always asks the user.
- `session-context.sh` (SessionStart): reports unpushed commits (awaiting review) and uncommitted changes.

## Conventions

- The curriculum is defined in `content/curriculum.json`: tracks → modules → lessons, each with its URL `slug` and metadata. Array order is display order. It's loaded by `src/lib/content/loader.ts` and validated against `src/lib/content/schema.ts`.
  - Track: `slug`, `title`, `description`, `audience`, `modules`. Module: `slug`, `title`, `description`, `lessons`. Lesson: `slug`, `title`, `summary`, `minutes` (estimated time), `file`.
  - `file` is the lesson's `.mdx` body, relative to `content/`. File and folder names are free-form and never appear in URLs. MDX files have no frontmatter.
  - Slugs are lowercase with hyphens and unique among siblings. Every `.mdx` under `content/` must be used by exactly one lesson, except in hidden files and folders (names starting with `.`), which are ignored and can't hold lessons. Unknown keys are errors; invalid content fails tests and the build.
- The git reference (`/git`, MAT-233) is defined in `recipes/recipes.json`: categories → recipes, loaded by `src/lib/recipes/loader.ts` and validated against `src/lib/recipes/schema.ts` with the same file rules as lessons (`.mdx` bodies relative to `recipes/`, no frontmatter, every `.mdx` used once). Recipe: `slug` (unique across all categories, since it's the URL), `title` (phrased the way people search), `summary`, `safety` (`safe`, `rewrites-local-history`, `discards-uncommitted-work` or `rewrites-shared-history`), `file`, and optional `lessons` (`"track/module/lesson"`) and `related` (recipe slugs), which must exist. Bodies are shell commands in neutral fences, compiled through the lesson pipeline, and end with how to undo the recipe ("Changed your mind?"). `/git` lists recipes by category with a search box (`RecipeSearch`); `/git/<slug>` renders the body with `LessonBody`, the safety level, and the lesson and related-recipe links.
  - Recipes that move commits or branches show a before/after graph, and lessons can too: a `<CommitGraph>` (tags on their own lines) holding a ```` ```commits before ```` fence and one or more ```` ```commits after ```` fences (```` ```commits after rebase ```` names one). One commit per line, oldest first: an id (letters and digits, optionally ending in `'`), optional parents as `^id` (the line above by default; two make a merge), the message, and optional refs as `git log` decorates them, `(HEAD -> main, origin/main)`. A message can't end in parentheses, since that's read as refs. `src/lib/content/remark-commit-graph.ts` validates it (`src/lib/content/commit-graph.ts` has the syntax and layout), so mistakes fail tests and the build. `CommitGraph` renders it statically: an `aria-hidden` SVG of the lines beside a text list of each state's commits, newest first, with commits no ref reaches marked unreachable. HEAD's branch stays in the straight first lane.
- Every code example comes in Python and JavaScript, shown as tabs; prose stays language-neutral. Put both fences in a `<CodeTabs>`, with the tags on their own lines. Output that differs by language goes in the same `<CodeTabs>` as a neutral fence after that language's code, naming its tab (```` ```text python ````); shared output goes after it as a plain fence. The reader's choice switches every block on the page and is remembered in localStorage.

  ````mdx
  <CodeTabs>
  ```python
  print(1 < 2)
  ```
  ```text python
  True
  ```
  ```js
  console.log(1 < 2);
  ```
  ```text js
  true
  ```
  </CodeTabs>
  ````

  - Every `<CodeTabs>` example can be run in the browser: it renders as an editor with a Run button and a console below (the highlighted code shows until the editor loads, and the language runner loads on the first run). Output fences stay as the expected output. `<CodeTabs type>` makes it a type-along block for beginners: the editor starts empty with the code shown faintly, pasting is blocked, Run turns on once the typed code matches (trailing spaces and blank lines at the end don't count), and Skip reveals the code. `type` is the only attribute `<CodeTabs>` takes, and it has no value.
  - `src/lib/content/remark-code-tabs.ts` enforces this, so violations fail tests and the build. A `<CodeTabs>` holds only fences: exactly one `python`/`py` and one `javascript`/`js`, plus neutral fences naming their tab. Fences outside it must be language-neutral (`NEUTRAL_LANGUAGES`: no language, text, shell/bash/console, json, yaml, toml, csv, diff, markdown, html, css, sql, dockerfile; plus jsx, vue, and angular-ts for framework components). Lessons in `SINGLE_LANGUAGE_LESSONS` are exempt until MAT-159/MAT-160 convert them.
- Coding exercises use `<Exercise id="...">` (tags on their own lines), also in both languages: the reader works in their selected language. Inside it, prose is the prompt; each language needs exactly one ```` ```python starter ```` / ```` ```js starter ```` fence and at least one hidden test, ```` ```python test <name> ````; `<Hint>` children are revealed one at a time. Tests are statement blocks using the user's code: `assert` or `assert_equal(actual, expected)` in Python, `assert(cond, message)` or `assertEqual(actual, expected)` in JavaScript. Ids are slugs, unique per lesson. `src/lib/content/remark-exercise.ts` enforces this; `src/lib/exercise/harness.ts` appends the tests to the reader's code. When every test passes, `window` gets an `EXERCISE_PASSED_EVENT` with `{ id, language }`.
  - For signed-in readers every Check is saved to `exercise_attempts` (code, counts, a hash of that language's hidden tests) through the `recordExerciseAttempt` server action, which checks the exercise against the curriculum (`src/lib/content/exercises.ts`), rejects attempts whose page ran outdated tests (the hash differs), and calls the security-definer RPC `record_exercise_attempt` (the only write path; it validates input, caps code at 20 KB, and allows 30 attempts per exercise per minute). A lesson is marked completed once every exercise in it has a pass, in either language, and every quiz question has a correct answer (`completeLessonIfDone` in `src/lib/progress/completion.ts`). The editor restores the latest code per language from the browser.
- Quizzes use `<Quiz>`, `<Question id="...">`, `<Option correct>`, and `<Explanation>` (`src/components/quiz/quiz.tsx` documents the syntax). Every `<Question>` needs an `id`: a slug, unique per lesson, enforced by `parseQuizzes` (`src/lib/content/quizzes.ts`) and the content tests. For signed-in readers every "Check answer" is saved to `quiz_answers` through the `recordQuizAnswer` server action, which grades the selected option indexes against the curriculum itself, rejects answers to a question that changed since the page loaded (`answerKeyHash`), and calls the security-definer RPC `record_quiz_answer` (30 answers per question per minute). Readers can reset and answer again; the latest answer is restored from the browser when the lesson is reopened, unless the question has changed since. Renaming a question id loses its saved answers and lets it earn XP again.
- The database stores user data only (profiles, progress, exercise attempts, quiz answers, XP, achievements). Every table has RLS.
- Schema changes go through Supabase migrations in `supabase/migrations/`. Never edit the remote schema by hand. Apply them locally with `npm run supabase -- start` (or `npm run supabase -- db reset`), then run `npm run db:types` to regenerate `src/lib/supabase/database.types.ts`. Agents never run `supabase db push` or `supabase link`; the user pushes to the remote project.
- Database tests are pgTAP files in `supabase/tests/`. Run them with `npm run test:db` against a running local Supabase. They are separate from `npm test` and not run in CI.
- Always run the Supabase CLI through `npm run supabase -- <command>` (`scripts/supabase.sh`). Each git worktree gets its own local stack on its own ports (the main checkout keeps API port 54321); `npm run supabase -- status` shows the worktree's API URL and keys for `.env.local`. Stop your stack with `npm run supabase -- stop` when done.
- Usernames are 3-30 characters: lowercase letters and digits in groups joined by single hyphens (`^[a-z0-9]+(-[a-z0-9]+)*$`), enforced by the `public.slug` domain and `profiles_username_length`. The sign-up trigger generates one from the email, e.g. `matthew-4821`.
- `lesson_progress` keys a lesson by `track_slug`, `module_slug`, and `lesson_slug` from the curriculum. Renaming a slug orphans its progress rows unless a migration renames them too.
- XP is awarded only by database triggers, in the same write that earns it: completing a lesson (`lesson_progress`), passing an exercise (`exercise_attempts`), or answering a quiz question correctly (`quiz_answers`). `xp_amount` sets the amounts (lesson 50, exercise 20, question 10) and each item pays once, even if undone and repeated. Server actions that can earn XP call `refresh()`; the header's `XpCounter` shows "+XP" when its total goes up. `xp_events` uses curriculum slugs too, so a slug rename must migrate its rows as well.
- Streaks are runs of days with XP, calculated in SQL (`user_streaks`) in `profiles.timezone`. `TimezoneSync` saves the browser's timezone when the profile has none, and /settings can change it; until then days are in UTC. A streak that ends yesterday is still current.
- The weekly leaderboard (`get_weekly_leaderboard`, MAT-118) ranks readers who opted in (`profiles.leaderboard_opt_in`) by XP earned since Monday 00:00 UTC: one week for everyone, unlike streaks. It returns only public profile fields and nothing about readers who haven't opted in.
- Badges are defined in `src/achievements/badges.ts`; add one by adding an entry to `BADGES`. Server actions that save progress call `awardBadges`, which rechecks every badge, so a new badge reaches readers who already qualify the next time they complete a lesson, pass an exercise, or answer a quiz question correctly. Earned badges are rows in `user_achievements`; inserts set only `achievement_id` (the other columns come from defaults). Profiles show every badge, earned or locked (`BadgeShowcase`, through the `get_public_badges` RPC), and the header's `BadgeToast` announces ones earned since the page loaded.
- Prettier formats the code (`.prettierrc.json`, Prettier's defaults); `npm run format` fixes what `format:check` flags. `.editorconfig` and `.vscode/settings.json` set up editors to match. Markdown, MDX, and the Supabase CLI's config and email templates are in `.prettierignore` because Prettier rewrites `<CodeTabs>` fences and four-backtick code spans. Bulk reformat commits go in `.git-blame-ignore-revs`, which GitHub uses automatically; run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once for local `git blame`.
- A page belongs to the reader who was signed in when it loaded, or, if it loaded signed out, to whoever first saves from it (`src/lib/profile/reader.ts`). `ReaderGuard` (root layout) reloads the page when a different reader is signed in, checking on navigation, tab visibility, window focus, and Back from the browser's cache. Being signed out only reloads on Back from the cache (after Log out), so an expired session doesn't lose a draft. Browser code that saves what a reader wrote on the page (exercise code, quiz answers, the code language) calls `confirmReader()` first instead of just checking for a session: it reloads instead of saving if someone else is signed in, and claims a page that loaded signed out.
- Conditional class names use `clsx`. Standard buttons use `Button` (`src/components/button.tsx`); pass it `className` only for layout.
- User code runs only in Web Workers (JavaScript) or Pyodide (Python), never on the server.
- Python programs run through the synchronous `runPython`, so `src/lib/runner/py-harness.ts` gives asyncio its own event loop, which sleeps in the worker between timers. `asyncio.run` works in examples and exercises, and `asyncio.to_thread` runs the call inline since there are no threads (so it shows no speed-up); top-level `await` doesn't, as in ordinary Python.
- Pyodide is self-hosted: `scripts/copy-pyodide.mjs` (run by `predev`/`prebuild`) copies it from the `pyodide` package to the gitignored `public/pyodide/<version>/`.
- The whole site is cross-origin isolated (COOP `same-origin`, COEP `credentialless` in `next.config.ts`) so Python's `input()` and JavaScript's `prompt()` can block on a SharedArrayBuffer and ask the reader inline in the console. Cross-origin no-cors requests are sent without cookies; cross-origin iframes need to opt in. Browsers without `credentialless` (Safari) aren't isolated, and `input()` and `prompt()` raise a friendly error there.
- Each Vercel build inlines its commit SHA as `APP_VERSION` (`src/lib/version.ts`). Open tabs compare it with `/api/version` and show `NewVersionToast` when a different version is live; they never refresh on their own. The check is off in builds without `VERCEL_GIT_COMMIT_SHA`.
