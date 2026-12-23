# geburtstage

Lists who has a birthday from today up to and including day 30, nearest first,
with the age they turn. The output is in German.

## Call

    geburtstage [file]
    geburtstage --web [file]

Without a file it reads `geburtstage.txt` in the current directory. The program
only reads the file.

The `geburtstage` command exists once the package is linked with `npm link`.
Without that, run `node src/cli.ts [--web] [file]` in the project. It needs
Node.js 22.18 or newer.

## The page

`--web` shows the same birthdays as a greeting card in the browser. It serves
the page on `http://127.0.0.1:4747/`, prints that address and opens the browser.
Stop it with Ctrl+C.

The nearest day stands large on the left, with a cake that has one candle per
year, or balloons where no age is known. The others follow on the right.

In a window up to 720 px wide the two halves stand one below the other. The page
is light or dark as the system is, and with reduced motion switched on no
confetti is shown.

The page is tested in Chromium. Install it once with
`npx playwright install chromium`, then run `npx playwright test`.

The page is reachable from this machine only and loads nothing from elsewhere.
Every reload reads the file and the date anew.

A missing, unreadable or non-UTF-8 file and broken lines are explained on the
page. The command keeps running, so fix the file and reload. If the address is
already in use, for example by a second start, the terminal says so and the
command ends.

## File format

UTF-8 text, one person per line:

    # Family
    Anna; 24.12.1989
    Ben; 03.01.

- `Name; DD.MM.YYYY`, with two digits for day and month.
- The year may be left out (`Name; DD.MM.`, with the trailing dot); that person
  is listed without an age.
- Blank lines and lines starting with `#` are skipped.
- Someone born on 29 February is listed on 28 February in years without that day.

A broken line (no such day, a date of birth in the future, no name, not exactly
one `;`, a date in another format) stops the whole list. Every broken line is named with its number and the
reason.

## Exit codes

| Code | Meaning |
|------|---------|
| 0 | The list, or the sentence that nobody has a birthday |
| 1 | Broken lines, or the file is missing, unreadable or not UTF-8; with `--web` only an address already in use |
| 2 | Wrong call: more than one file, `--web` not first, or an invalid `GEBURTSTAGE_HEUTE` |

`GEBURTSTAGE_HEUTE=YYYY-MM-DD` replaces the clock, for tests and demonstrations.
