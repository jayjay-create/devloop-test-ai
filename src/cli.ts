#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { type IsoDay, upcomingBirthdays } from "./birthdays.ts";

// The local day of the clock, not the UTC day of toISOString().
function localDay(now: Date): IsoDay {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function missingMessage(file: string, isDefault: boolean): string {
  if (isDefault) {
    return `Die Datei ${resolve(file)} fehlt. Lege sie an, eine Person je Zeile („Name; TT.MM.JJJJ“), oder nenne eine andere: geburtstage <Datei>`;
  }
  return `Die Datei ${file} gibt es nicht. Prüfe den Pfad; er gilt ab dem aktuellen Verzeichnis.`;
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

  let bytes: Buffer;
  try {
    bytes = readFileSync(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      console.error(missingMessage(file, args.length === 0));
    } else {
      console.error(
        `Die Datei ${file} lässt sich nicht lesen. Ist es eine Datei, und darfst du sie lesen?`,
      );
    }
    return 1;
  }
  let content: string;
  try {
    // fatal: without it a wrong byte silently becomes "�".
    content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    console.error(
      `Die Datei ${file} ist nicht in UTF-8 gespeichert. Speichere sie in UTF-8 neu.`,
    );
    return 1;
  }

  const result = upcomingBirthdays(content, today);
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
