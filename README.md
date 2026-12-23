# geburtstage

Lists who has a birthday from today up to and including day 30, nearest first,
with the age they turn. The output is in German.

## Call

    geburtstage [file]

Without an argument it reads `geburtstage.txt` in the current directory. The
program only reads the file.

The `geburtstage` command exists once the package is linked with `npm link`.
Without that, run `node src/cli.ts [file]` in the project. It needs Node.js
22.18 or newer.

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
| 1 | Broken lines, or the file is missing, unreadable or not UTF-8 |
| 2 | Wrong call: more than one argument, or an invalid `GEBURTSTAGE_HEUTE` |

`GEBURTSTAGE_HEUTE=YYYY-MM-DD` replaces the clock, for tests and demonstrations.
