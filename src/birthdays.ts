export type IsoDay = string; // "YYYY-MM-DD"
export type LineError = { line: number; content: string; reason: string };
export type Result =
  | { ok: true; text: string }
  | { ok: false; errors: LineError[] };

const WINDOW_DAYS = 30;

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

function parseToday(today: IsoDay) {
  const match = /^(\d{4})-(\d\d)-(\d\d)$/.exec(today);
  const [year, month, day] = (match?.slice(1) ?? []).map(Number);
  if (!match || !isRealDay(year, month, day)) {
    throw new RangeError(`not a real day: ${today}`);
  }
  return { year, month, day };
}

function parseRecord(line: string) {
  const match = /^([^;]*[^;\s])\s*;\s*(\d\d)\.(\d\d)\.(\d{4})$/.exec(line);
  if (!match) return undefined;
  const [, name, day, month, year] = match;
  if (!isRealDay(Number(year), Number(month), Number(day))) return undefined;
  return { name, day, month, year: Number(year) };
}

function distanceLabel(days: number): string {
  if (days === 0) return "heute";
  if (days === 1) return "morgen";
  return `in ${days} Tagen`;
}

export function upcomingBirthdays(fileContent: string, today: IsoDay): Result {
  const { year, month, day } = parseToday(today);
  const todayNumber = dayNumber(year, month, day);
  const entries: { days: number; text: string }[] = [];
  const errors: LineError[] = [];
  for (const [index, line] of fileContent.split("\n").entries()) {
    // trim() also takes the BOM and the CR of CRLF.
    const content = line.trim();
    if (content === "" || content.startsWith("#")) continue;
    const record = parseRecord(content);
    if (!record) {
      errors.push({ line: index + 1, content, reason: "nicht lesbar" });
      continue;
    }
    const inYear = (y: number) =>
      dayNumber(y, Number(record.month), Number(record.day));
    const nextYear = inYear(year) < todayNumber ? year + 1 : year;
    const days = inYear(nextYear) - todayNumber;
    if (days > WINDOW_DAYS) continue;
    const age = nextYear - record.year;
    entries.push({
      days,
      text: `${record.day}.${record.month}. (${distanceLabel(days)})  ${record.name} wird ${age}`,
    });
  }
  if (errors.length > 0) return { ok: false, errors };
  // The sort is stable: the same day stays in file order.
  entries.sort((a, b) => a.days - b.days);
  if (entries.length === 0) {
    const text = `In den nächsten ${WINDOW_DAYS} Tagen hat niemand Geburtstag.`;
    return { ok: true, text };
  }
  return { ok: true, text: entries.map((entry) => entry.text).join("\n") };
}
