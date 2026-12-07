# Flipwise — notes for Claude

Personal Quizlet-style flashcards PWA (Russian UI). Local-only data (IndexedDB), no backend, no login.
Each user brings their own AI API key (stored in localStorage) for example sentences.

## Stack

Vite 8 · React 19 · TypeScript 7 (`tsc --noEmit` only; Biome does not type-check) · Tailwind CSS 4 (tokens via `@theme` in `src/index.css`) ·
Motion 14 (`motion/react`) · React Router 8 (**hash router** for GitHub Pages) · Dexie 4 · Zod 4 · vite-plugin-pwa 2 · Biome 2 · Vitest 5.

## Commands

- `npm run dev` — dev server
- `npm run check` / `npm run check:fix` — Biome lint + format
- `npm run typecheck` — TypeScript
- `npm test` — Vitest (`npm test -- --run` for a single run)
- `npm run build` — production build (`BASE_PATH=/flipwise/` for Pages)
- `npm run e2e` / `npm run e2e:perf` — Playwright checks on the production build (see `e2e/README.md`)

All four (check, typecheck, test, build) must pass before every commit; CI runs the same.

## Layout

- `src/app` — App shell, router, page transitions, theme, error boundary, PWA update prompt
- `src/design` — design primitives (Button, IconButton, Sheet, Menu, Field + Segmented/SegmentedField/Checkbox, SearchField, EmptyState, SectionHeader, Progress/Ring, Toast, TopBar, StudyBar, Confetti, icons, Logo, `motion.ts` springs, `useWindowKeydown`/`useMediaQuery`/`useKeyboardFrame`)
- `src/db` — Dexie schema (`db.ts`), repositories (`decks.ts`, `progress.ts`, `sessions.ts`), live-query hooks
- `src/features/*` — screens per feature (decks, flashcards, learn, test, study, search, hard, ai, settings, tts); `study` holds what Flashcards, Learn and Test share (scope, saved sessions, `StudyShell`, `useStudyRoute`, `useStudySession`)
- `src/lib` — pure helpers (answer matching, import parsing, backup, shuffle, storage)
- `src/i18n/ru.ts` — **all** UI strings; never hard-code Russian text in components
- `e2e/` — Playwright browser checks (navigation, layout jumps, perf at 4× CPU, PWA caching) + the manual iOS Simulator checklist in `e2e/README.md`
- Как всё связано и почему — `docs/ARCHITECTURE.md` (обновлять вместе с изменением архитектуры)

## Structure rules

- **Imports.** `@/` is the alias for `src`; use it for everything outside the current folder, `./` for neighbours, never `../`.
- **Barrels.** Only `@/design`, `@/lib` and `@/db` have an `index.ts` (explicit `export { … }`, Biome forbids barrels elsewhere). Import from them **only in `features` and `app`**; inside those three layers (and between `lib` and `db`) use direct paths, otherwise `lib/backup.ts` ↔ `db/*` becomes a cycle. Features import each other by direct path, so lazy routes and the `ai-*` chunks stay separate.
- **Folders.** `Foo/index.tsx` (the component itself) exists only for a component split into parts (hooks, sub-components, a pure reducer). Small components stay `Foo.tsx`; there is no `components/` folder.
- **Limits.** A component is ~200 lines, any file ~300 (`ru.ts` excepted). Biome errors on a function over 200 lines.
- **Comments.** Only the _why_ that the code can't show (a browser quirk, a race, a rule from the product). No comments that retell the code, no JSDoc on obvious functions; keep every `biome-ignore` with its reason.

## Conventions

- Pure logic lives in `src/lib` and the engines (`learnEngine.ts`, `testGenerator.ts`, `ai/prompt.ts`) and is covered by unit tests next to the file (`*.test.ts`).
- Design tokens: use semantic Tailwind colours (`bg-surface`, `text-ink-2`, `bg-primary`, `text-good`…) and the `raised` / `primary-fill` utilities. Never use raw hex in components except for the logo.
- Primary action visible, secondary actions behind the "…" `Menu`. Deletions happen immediately with an "Отменить" toast instead of confirm dialogs.
- Animations are springs from `src/design/motion.ts`; `MotionConfig reducedMotion="user"` respects `prefers-reduced-motion`.
- localStorage keys are prefixed `flipwise.` (GitHub Pages shares one origin across a user's projects).
- A deck takes at most `MAX_CARDS` (250, `src/lib/limits.ts`) cards through the editor and import; existing bigger decks and backups are never truncated. All cards of a deck are mounted on its page.
- **Verifying UI/navigation/perf/PWA changes:** run `npm run e2e` (and `npm run e2e:perf` for list/render changes) and walk the iOS Simulator checklist in `e2e/README.md` when routing, transitions or `vite.config.ts` change. Add a spec for every new bug of this kind.
- Dexie schema changes require a new `version()` (FSRS fields will be added that way).
- **Plans: after a plan is approved, do NOTHING else** — no branch, no edits, no commands. Only save the plan to `plans/<short-name>.md` (gitignored) and stop; implementation starts only when the user explicitly asks.
- Commits: Conventional Commits in English (`feat:`, `fix:`, `chore:`, `docs:`, `test:`). After the first push, features go through `feat/*` branches and PRs.
- **Trello** (https://trello.com/b/UemwwAdw/my-trello-board, lists Idea → TODO → WIP → REVIEW → DONE, via the Trello MCP connector): before starting any task that changes code, look for its card; if none, create one in TODO (or ask). When implementation actually starts move it to WIP, when the PR is opened to REVIEW, after merge to DONE. Moving to WIP is part of starting implementation, so it does not break the "after a plan is approved do nothing else" rule. New ideas go to Idea. If the Trello connector is unavailable, say so and continue.
