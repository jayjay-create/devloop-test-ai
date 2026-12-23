<!-- devloop: 0.242.0 1664125 -->
# Environment

## Running it

A command-line tool: no processes, no ports, no services, no run costs money.

- Node.js 22.18 or newer, which runs the TypeScript files directly; there is no
  build step and there are no runtime dependencies.
- After a clone or a changed dependency: `npm ci` (development dependencies only:
  `typescript`, `@types/node`, `@biomejs/biome`).
- Run it: `node src/cli.ts [file]`. Without an argument it reads
  `geburtstage.txt` of the current directory.
- `GEBURTSTAGE_HEUTE=YYYY-MM-DD` replaces the clock, for tests and demonstrations.
- Tests: `npm test`. A single one: `node --test --test-name-pattern="<name>"`.
- All blocking checks: `make check`. The secrets check needs `gitleaks` on the
  machine (on a Mac: `brew install gitleaks`). Formatting is applied with
  `make fmt-write`.

## Language

language: German
language-recorded: 2026-12-23
