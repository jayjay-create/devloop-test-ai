#!/usr/bin/env node
import { type IsoDay, upcomingBirthdays } from "./birthdays.ts";
import { load } from "./load.ts";

// The local day of the clock, not the UTC day of toISOString().
function localDay(now: Date): IsoDay {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

// Returns the exit code; setting it lets Node flush the output before it ends.
function main(args: string[]): number {
  const today = process.env.GEBURTSTAGE_HEUTE ?? localDay(new Date());
  const file = args[0] ?? "geburtstage.txt";

  if (args.length > 1) {
    console.error("Aufruf: geburtstage [Datei]");
    return 2;
  }
  try {
    // It throws for nothing but a today that is no real day.
    upcomingBirthdays("", today);
  } catch {
    console.error(
      `GEBURTSTAGE_HEUTE ist kein Tag in der Form JJJJ-MM-TT: „${today}“`,
    );
    return 2;
  }

  const loaded = load(file, args.length === 0);
  if (!loaded.ok) {
    console.error(loaded.message);
    return 1;
  }

  const result = upcomingBirthdays(loaded.content, today);
  if (result.ok) {
    console.log(result.text);
    return 0;
  }
  console.error(
    `Nichts aufgelistet. Bitte korrigiere diese Zeilen in ${file}:`,
  );
  for (const { line, content, reason } of result.errors) {
    console.error(`Zeile ${line}: ${reason}: ${content}`);
  }
  return 1;
}

process.exitCode = main(process.argv.slice(2));
