@AGENTS.md

# Bytewise

An educational site that teaches CS and software development fundamentals. The full design (stack, data model, trade-offs) is in the Linear project description for **Bytewise** (team `MAT`).

## Workflow

- Linear is the task tracker and scratchpad. Pick up the next issue in the active milestone, move it to In Progress, and mark it Done when it ships. Record notes and decisions as issue comments.
- Keep each change small enough to ship in a day. A steady daily commit history is a project goal.
- Commit messages start with the issue key: `MAT-96: load lessons from content/`.
- Run `npm run lint` and `npx tsc --noEmit` (and `npm test` once it exists) before committing.

## Conventions

- Lessons are MDX in `content/<track>/<module>/<lesson>.mdx`; ordering comes from frontmatter and `_meta.json`, not the database.
- The database stores user data only (profiles, progress, attempts, XP, achievements). Every table has RLS.
- Schema changes go through Supabase migrations in `supabase/migrations/`. Never edit the remote schema by hand.
- Badge rules are defined in code under `src/achievements/`.
- User code runs only in Web Workers (JavaScript) or Pyodide (Python), never on the server.
