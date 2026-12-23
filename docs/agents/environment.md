<!-- devloop: 0.242.0 1664125 -->
# Environment

## Running it

A command-line tool: no services, no run costs money. The list ends by itself;
only `--web` starts a process that stays and takes a port.

- Node.js 22.18 or newer, which runs the TypeScript files directly; there is no
  build step and there are no runtime dependencies.
- After a clone or a changed dependency: `npm ci` (development dependencies only:
  `typescript`, `@types/node`, `@biomejs/biome`, `@playwright/test`).
- Run it: `node src/cli.ts [file]`. Without an argument it reads
  `geburtstage.txt` of the current directory.
- The page: `node src/cli.ts --web [file]` serves it on
  `http://127.0.0.1:4747/`, opens the browser (`open`, elsewhere `xdg-open`) and
  runs until Ctrl+C.
- For tests only: `GEBURTSTAGE_PORT` replaces the port (`0` picks a free one),
  `GEBURTSTAGE_KEIN_BROWSER=1` keeps the browser closed. The tests expect port
  4747 to be free; the one test that needs it is skipped otherwise.
- `GEBURTSTAGE_HEUTE=YYYY-MM-DD` replaces the clock, for tests and demonstrations.
- Tests: `npm test`. A single one: `node --test --test-name-pattern="<name>"`.
- Browser tests of the page: `npx playwright test`, specs in `e2e/`, Chromium
  only. They need the browser named below; on Linux and in CI it is installed
  with `npx playwright install --with-deps chromium`. They serve the page on a
  free port and open no browser window.
- All blocking checks: `make check`. The secrets check needs `gitleaks` on the
  machine (on a Mac: `brew install gitleaks`). Formatting is applied with
  `make fmt-write`.

## Installed outside the project

- Chromium of Playwright, a few hundred MB: `npx playwright install chromium`,
  into `~/Library/Caches/ms-playwright/` (`chromium-1260`,
  `chromium_headless_shell-1260`).

## Language

language: German
language-recorded: 2026-12-23
