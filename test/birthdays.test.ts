import assert from "node:assert/strict";
import { test } from "node:test";
import { readUpcoming, upcomingBirthdays } from "../src/birthdays.ts";

// A zone with daylight saving, whatever the machine or the CI runner is set to.
process.env.TZ = "Europe/Berlin";

test("a birthday today is listed as heute with the age", () => {
  assert.deepEqual(upcomingBirthdays("Anna; 23.12.1990\n", "2026-12-23"), {
    ok: true,
    text: "23.12. (heute)  Anna wird 36",
  });
});

test("day 1 and day 30 are listed, day 31 and yesterday are not", () => {
  const file = [
    "Morgen; 02.06.1990",
    "Dreissig; 01.07.1990",
    "Einunddreissig; 02.07.1990",
    "Gestern; 31.05.1990",
  ].join("\n");
  assert.deepEqual(upcomingBirthdays(file, "2026-06-01"), {
    ok: true,
    text: [
      "02.06. (morgen)  Morgen wird 36",
      "01.07. (in 30 Tagen)  Dreissig wird 36",
    ].join("\n"),
  });
});

test("a January birthday is listed with next year's age in late December", () => {
  assert.deepEqual(upcomingBirthdays("Jan; 05.01.1990", "2026-12-23"), {
    ok: true,
    text: "05.01. (in 13 Tagen)  Jan wird 37",
  });
});

test("entries are ordered nearest first, the same day in file order", () => {
  const file = [
    "Spaet; 30.12.1990",
    "Zora; 24.12.1990",
    "Anna; 24.12.2000",
    "Heute; 23.12.1980",
  ].join("\n");
  assert.deepEqual(upcomingBirthdays(file, "2026-12-23"), {
    ok: true,
    text: [
      "23.12. (heute)  Heute wird 46",
      "24.12. (morgen)  Zora wird 36",
      "24.12. (morgen)  Anna wird 26",
      "30.12. (in 7 Tagen)  Spaet wird 36",
    ].join("\n"),
  });
});

test("a line that cannot be read makes the result not ok", () => {
  const file = [
    "Anna; 23.12.1990",
    "Ohne Semikolon 24.12.1990",
    "; 24.12.1990",
    "Zwei; Semikolons; 24.12.1990",
    "Februar; 31.02.1990",
    "Monat; 01.13.1990",
    "Kurz; 1.1.1990",
    "Lang; 24.12.19901",
    "Ohne Punkt; 24.12",
    "April; 31.04.",
  ].join("\n");
  const result = upcomingBirthdays(file, "2026-12-23");
  assert.equal(result.ok, false);
  assert.deepEqual(
    !result.ok && result.errors.map(({ line, content }) => [line, content]),
    file
      .split("\n")
      .slice(1)
      .map((content, index) => [index + 2, content]),
  );
});

test("comment and blank lines are skipped, BOM and CRLF break nothing", () => {
  const file =
    "\uFEFF# Familie\r\n\r\n   \r\n  #Ben; 23.12.1990\r\n  # eingerueckt\r\n  Anna; 23.12.1990  \r\n";
  assert.deepEqual(upcomingBirthdays(file, "2026-12-23"), {
    ok: true,
    text: "23.12. (heute)  Anna wird 36",
  });
});

test("lines ending in CR alone are read one by one", () => {
  const file = "# Familie\rAnna; 23.12.1990\r";
  assert.deepEqual(upcomingBirthdays(file, "2026-12-23"), {
    ok: true,
    text: "23.12. (heute)  Anna wird 36",
  });
});

test("with nobody in the window the text is one sentence saying so", () => {
  for (const file of ["", "# leer\n", "Jan; 05.06.1990\n"]) {
    assert.deepEqual(upcomingBirthdays(file, "2026-12-23"), {
      ok: true,
      text: "In den nächsten 30 Tagen hat niemand Geburtstag.",
    });
  }
});

test("the distance stays right across both daylight saving changes", () => {
  for (const [today, birthday, label] of [
    ["2026-03-28", "30.03.", "30.03. (in 2 Tagen)"],
    ["2026-10-24", "26.10.", "26.10. (in 2 Tagen)"],
  ]) {
    assert.deepEqual(upcomingBirthdays(`Anna; ${birthday}1990`, today), {
      ok: true,
      text: `${label}  Anna wird 36`,
    });
  }
});

test("a today that is no real day throws", () => {
  for (const today of ["2026-02-30", "2026-13-01", "morgen", "2026-1-1", ""]) {
    assert.throws(() => upcomingBirthdays("", today), RangeError, today);
  }
});

test("a line without a year is listed without wird N", () => {
  assert.deepEqual(upcomingBirthdays("Anna; 24.12.\n", "2026-12-23"), {
    ok: true,
    text: "24.12. (morgen)  Anna",
  });
});

test("29 February without a year is accepted", () => {
  assert.deepEqual(upcomingBirthdays("Anna; 29.02.\n", "2028-02-29"), {
    ok: true,
    text: "29.02. (heute)  Anna",
  });
  assert.deepEqual(upcomingBirthdays("Anna; 29.02.\n", "2027-02-28"), {
    ok: true,
    text: "28.02. (heute)  Anna",
  });
});

test("born on 29 February is listed on 28.02. in a common year, 29.02. in a leap year", () => {
  for (const [today, text] of [
    ["2027-02-28", "28.02. (heute)  Anna wird 27"],
    ["2028-02-28", "29.02. (morgen)  Anna wird 28"],
  ]) {
    assert.deepEqual(upcomingBirthdays("Anna; 29.02.2000", today), {
      ok: true,
      text,
    });
  }
});

test("on 1 March before a leap year the next 29 February is outside the window", () => {
  assert.deepEqual(upcomingBirthdays("Anna; 29.02.2000", "2027-03-01"), {
    ok: true,
    text: "In den nächsten 30 Tagen hat niemand Geburtstag.",
  });
});

test("someone born today is listed without an age", () => {
  assert.deepEqual(upcomingBirthdays("Mia; 23.12.2026", "2026-12-23"), {
    ok: true,
    text: "23.12. (heute)  Mia",
  });
});

test("each kind of broken line is not ok and says why", () => {
  const noSemicolon = "erwartet wird „Name; TT.MM.JJJJ“ mit genau einem „;“";
  const noDate = "das Datum ist nicht TT.MM.JJJJ oder TT.MM.";
  const noDay = "diesen Tag gibt es nicht";
  for (const [content, reason] of [
    ["Anna; 31.02.1990", noDay],
    ["Anna; 29.02.2023", noDay],
    ["Anna 24.12.1990", noSemicolon],
    ["Anna; Ben; 24.12.1990", noSemicolon],
    ["; 24.12.1990", "der Name fehlt"],
    ["Anna; 1.1.1990", noDate],
    ["Anna; 24.12.90", noDate],
    ["Anna; am 24.12.1990", noDate],
  ]) {
    assert.deepEqual(
      upcomingBirthdays(content, "2026-12-23"),
      { ok: false, errors: [{ line: 1, content, reason }] },
      content,
    );
  }
});

test("a date of birth in the future is a broken line", () => {
  const content = "Mia; 24.12.2026";
  assert.deepEqual(upcomingBirthdays(content, "2026-12-23"), {
    ok: false,
    errors: [
      { line: 1, content, reason: "das Geburtsdatum liegt in der Zukunft" },
    ],
  });
});

test("all broken lines are reported, numbers counting every line", () => {
  const file =
    "# Familie\r\n\r\nBen; 31.02.1990\r\nAnna; 24.12.1990\r\n  # Freunde\r\nOhne Semikolon\r\n";
  const result = upcomingBirthdays(file, "2026-12-23");
  assert.deepEqual(
    !result.ok && result.errors.map(({ line, content }) => [line, content]),
    [
      [3, "Ben; 31.02.1990"],
      [6, "Ohne Semikolon"],
    ],
  );
});

test("control characters from the file never reach the terminal", () => {
  assert.deepEqual(
    upcomingBirthdays("An\u001b[31mna; 24.12.1989", "2026-12-23"),
    {
      ok: true,
      text: "24.12. (morgen)  An?[31mna wird 37",
    },
  );
  const result = upcomingBirthdays("Ben\u0007 30.12.2000", "2026-12-23");
  assert.equal(!result.ok && result.errors[0].content, "Ben? 30.12.2000");
});

test("readUpcoming returns name, next day, days until and age, nearest first", () => {
  const file = "Jan; 05.01.1990\nAnna; 23.12.1990\n";
  assert.deepEqual(readUpcoming(file, "2026-12-23"), {
    ok: true,
    entries: [
      { name: "Anna", date: "2026-12-23", days: 0, age: 36 },
      { name: "Jan", date: "2027-01-05", days: 13, age: 37 },
    ],
  });
});

test("readUpcoming gives no age without a year or at age 0", () => {
  const file = "Ohne; 24.12.\nBaby; 25.12.2025\nNeu; 23.12.2026\n";
  assert.deepEqual(readUpcoming(file, "2026-12-23"), {
    ok: true,
    entries: [
      { name: "Neu", date: "2026-12-23", days: 0 },
      { name: "Ohne", date: "2026-12-24", days: 1 },
      { name: "Baby", date: "2026-12-25", days: 2, age: 1 },
    ],
  });
});

test("readUpcoming moves 29 February to the 28th in a year without it", () => {
  assert.deepEqual(readUpcoming("Leo; 29.02.2000\n", "2027-02-27"), {
    ok: true,
    entries: [{ name: "Leo", date: "2027-02-28", days: 1, age: 27 }],
  });
});

test("readUpcoming returns the line errors and no entries", () => {
  assert.deepEqual(readUpcoming("Anna; 24.12.\nBen; 31.02.\n", "2026-12-23"), {
    ok: false,
    errors: [
      { line: 2, content: "Ben; 31.02.", reason: "diesen Tag gibt es nicht" },
    ],
  });
});
