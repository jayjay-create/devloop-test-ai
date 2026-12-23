#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { type IsoDay, upcomingBirthdays } from "./birthdays.ts";

// The local day of the clock, not the UTC day of toISOString().
function localDay(now: Date): IsoDay {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

const today = process.env.GEBURTSTAGE_HEUTE ?? localDay(new Date());
const file = process.argv[2] ?? "geburtstage.txt";

const result = upcomingBirthdays(readFileSync(file, "utf8"), today);
if (result.ok) {
  console.log(result.text);
} else {
  process.exitCode = 1;
}
