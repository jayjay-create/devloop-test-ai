export type IsoDay = string; // "YYYY-MM-DD"
export type LineError = { line: number; content: string; reason: string };
export type Result =
  { ok: true; text: string } | { ok: false; errors: LineError[] };
export type Upcoming = {
  name: string;
  date: IsoDay; // the next birthday
  days: number; // until then, 0 is today
  age?: number; // the age reached; absent without a year and at 0
};
export type ReadResult =
  { ok: true; entries: Upcoming[] } | { ok: false; errors: LineError[] };

const WINDOW_DAYS = 30;
// Stands in for a year left out: a leap year, so every day of a year is real.
const ANY_LEAP_YEAR = 2000;
export const NOBODY = `In den nächsten ${WINDOW_DAYS} Tagen hat niemand Geburtstag.`;

// UTC has no daylight saving, so every day has the same length.
function dayNumber(year: number, month: number, day: number): number {
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

// Date rolls 31.02. over into March, so a real day survives the round trip.
function isRealDay(year: number, month: number, day: number): boolean {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

// Only 29.02. is missing in some years; it then moves to the 28th.
function dayOfMonthIn(year: number, month: number, day: number): number {
  return isRealDay(year, month, day) ? day : 28;
}

function isoDay(year: number, month: number, day: number): IsoDay {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${String(year).padStart(4, "0")}-${two(month)}-${two(day)}`;
}

function parseToday(today: IsoDay) {
  const match = /^(\d{4})-(\d\d)-(\d\d)$/.exec(today);
  const [year, month, day] = (match?.slice(1) ?? []).map(Number);
  if (!match || !isRealDay(year, month, day)) {
    throw new RangeError(`not a real day: ${today}`);
  }
  return { year, month, day };
}

// Returns the record, or the reason why the line is not one.
function parseRecord(line: string, todayNumber: number) {
  const parts = line.split(";").map((part) => part.trim());
  if (parts.length !== 2) {
    return "erwartet wird „Name; TT.MM.JJJJ“ mit genau einem „;“";
  }
  const [name, date] = parts;
  if (name === "") return "der Name fehlt";
  const match = /^(\d\d)\.(\d\d)\.(\d{4})?$/.exec(date);
  if (!match) return "das Datum ist nicht TT.MM.JJJJ oder TT.MM.";
  const [, day, month, year] = match;
  const checkYear = Number(year ?? ANY_LEAP_YEAR);
  if (!isRealDay(checkYear, Number(month), Number(day))) {
    return "diesen Tag gibt es nicht";
  }
  if (
    year &&
    dayNumber(Number(year), Number(month), Number(day)) > todayNumber
  ) {
    return "das Geburtsdatum liegt in der Zukunft";
  }
  return { name, day, month, year: year ? Number(year) : undefined };
}

export function distanceLabel(days: number): string {
  if (days === 0) return "heute";
  if (days === 1) return "morgen";
  return `in ${days} Tagen`;
}

// The birthdays of the window as data, nearest first.
export function readUpcoming(fileContent: string, today: IsoDay): ReadResult {
  const { year, month, day } = parseToday(today);
  const todayNumber = dayNumber(year, month, day);
  const entries: Upcoming[] = [];
  const errors: LineError[] = [];
  for (const [index, line] of fileContent.split(/\r\n?|\n/).entries()) {
    // trim() also takes the BOM. Names and broken lines are printed, so no
    // control character may steer the terminal.
    const content = line.trim().replace(/(?!\t)\p{Cc}/gu, "?");
    if (content === "" || content.startsWith("#")) continue;
    const record = parseRecord(content, todayNumber);
    if (typeof record === "string") {
      errors.push({ line: index + 1, content, reason: record });
      continue;
    }
    const birthMonth = Number(record.month);
    const birthDay = Number(record.day);
    const inYear = (y: number) =>
      dayNumber(y, birthMonth, dayOfMonthIn(y, birthMonth, birthDay));
    const birthdayYear = inYear(year) < todayNumber ? year + 1 : year;
    const days = inYear(birthdayYear) - todayNumber;
    if (days > WINDOW_DAYS) continue;
    const entry: Upcoming = {
      name: record.name,
      date: isoDay(
        birthdayYear,
        birthMonth,
        dayOfMonthIn(birthdayYear, birthMonth, birthDay),
      ),
      days,
    };
    // Without a year there is no age, and an age of 0 is not said.
    if (record.year !== undefined && birthdayYear > record.year) {
      entry.age = birthdayYear - record.year;
    }
    entries.push(entry);
  }
  if (errors.length > 0) return { ok: false, errors };
  // The sort is stable: the same day stays in file order.
  // The sort is stable: the same day stays in file order.
  entries.sort((a, b) => a.days - b.days);
  return { ok: true, entries };
}

export function upcomingBirthdays(fileContent: string, today: IsoDay): Result {
  const result = readUpcoming(fileContent, today);
  if (!result.ok) return result;
  if (result.entries.length === 0) {
    return { ok: true, text: NOBODY };
  }
  const lines = result.entries.map(({ name, date, days, age }) => {
    const [, month, day] = date.split("-");
    const ageText = age ? ` wird ${age}` : "";
    return `${day}.${month}. (${distanceLabel(days)})  ${name}${ageText}`;
  });
  return { ok: true, text: lines.join("\n") };
}
