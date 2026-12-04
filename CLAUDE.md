@AGENTS.md

# Bytewise

An educational site that teaches CS and software development fundamentals. The full design (stack, data model, trade-offs) is in the Linear project description for **Bytewise** (team `MAT`).

## Workflow

- Linear is the task tracker and scratchpad. Pick up the next issue in the active milestone, move it to In Progress, and mark it Done when it ships. Record notes and decisions as issue comments.
- Keep each change small enough to ship in a day. A steady daily commit history is a project goal.
- Commit messages start with the issue key: `MAT-96: load lessons from content/`.
- Run `npm run lint`, `npm run typecheck`, and `npm test` before committing. CI (`.github/workflows/ci.yml`) runs the same checks plus `npm run build` on every push and PR.
- Tests live next to the code they cover as `*.test.ts(x)` under `src/`. Vitest can't render async Server Components; cover those with E2E tests later.

## Conventions

- The curriculum is defined in `content/curriculum.json`: tracks → modules → lessons, each with its URL `slug` and metadata. Array order is display order. It's loaded by `src/lib/content/loader.ts` and validated against `src/lib/content/schema.ts`.
  - Track: `slug`, `title`, `description`, `audience`, `modules`. Module: `slug`, `title`, `description`, `lessons`. Lesson: `slug`, `title`, `summary`, `minutes` (estimated time), `file`.
  - `file` is the lesson's `.mdx` body, relative to `content/`. File and folder names are free-form and never appear in URLs. MDX files have no frontmatter.
  - Slugs are lowercase with hyphens and unique among siblings. Every `.mdx` under `content/` must be used by exactly one lesson. Unknown keys are errors; invalid content fails tests and the build.
- The database stores user data only (profiles, progress, attempts, XP, achievements). Every table has RLS.
- Schema changes go through Supabase migrations in `supabase/migrations/`. Never edit the remote schema by hand.
- Badge rules are defined in code under `src/achievements/`.
- User code runs only in Web Workers (JavaScript) or Pyodide (Python), never on the server.
