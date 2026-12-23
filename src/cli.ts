#!/usr/bin/env node
import { spawn } from "node:child_process";
import {
  type IsoDay,
  isoDay,
  type LineError,
  readUpcoming,
  upcomingBirthdays,
} from "./birthdays.ts";
import { load } from "./load.ts";
import { type Problem, renderPage } from "./page.ts";
import { type Answer, serve } from "./server.ts";

const DEFAULT_PORT = 4747;

// The local day of the clock, not the UTC day of toISOString().
function localDay(now: Date): IsoDay {
  return isoDay(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function brokenLines(file: string, errors: LineError[]): Required<Problem> {
  return {
    message: `Nichts aufgelistet. Bitte korrigiere diese Zeilen in ${file}:`,
    lines: errors.map(
      ({ line, content, reason }) => `Zeile ${line}: ${reason}: ${content}`,
    ),
  };
}

function htmlAnswer(status: number, body: string): Answer {
  return { status, type: "text/html; charset=utf-8", body };
}

// What a request for the page gets.
function webAnswer(file: string, isDefault: boolean, today: IsoDay): Answer {
  const loaded = load(file, isDefault, "geburtstage --web");
  if (!loaded.ok) return htmlAnswer(500, renderPage(loaded));
  const read = readUpcoming(loaded.content, today);
  if (!read.ok) {
    return htmlAnswer(500, renderPage(brokenLines(file, read.errors)));
  }
  return htmlAnswer(200, renderPage(read));
}

// The address is printed anyway, so a browser that does not open is no error.
function openBrowser(url: string): void {
  if (process.env.GEBURTSTAGE_KEIN_BROWSER === "1") return;
  const opener = process.platform === "darwin" ? "open" : "xdg-open";
  spawn(opener, [url], { stdio: "ignore", detached: true })
    .on("error", () => {})
    .unref();
}

// Returns the exit code; setting it lets Node flush the output before it ends.
function main(args: string[]): number {
  const clock = () => process.env.GEBURTSTAGE_HEUTE ?? localDay(new Date());
  const today = clock();
  const web = args[0] === "--web";
  const files = web ? args.slice(1) : args;
  const file = files[0] ?? "geburtstage.txt";
  const isDefault = files.length === 0;

  if (files.length > 1 || files.includes("--web")) {
    console.error("Aufruf: geburtstage [--web] [Datei]");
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

  if (web) {
    const port = Number(process.env.GEBURTSTAGE_PORT ?? DEFAULT_PORT);
    // The server keeps the process running until Ctrl+C.
    serve(
      port,
      () => webAnswer(file, isDefault, clock()),
      (url) => {
        console.log(
          `Die Geburtstagskarte steht unter ${url} bereit. Strg+C beendet sie.`,
        );
        openBrowser(url);
      },
      (url) => {
        console.error(
          `Die Adresse ${url} ist belegt. Läuft die Karte schon? Dann öffne die Adresse, oder beende das laufende Programm mit Strg+C und starte neu.`,
        );
        process.exitCode = 1;
      },
    );
    return 0;
  }

  const loaded = load(file, isDefault);
  if (!loaded.ok) {
    console.error(loaded.message);
    return 1;
  }

  const result = upcomingBirthdays(loaded.content, today);
  if (result.ok) {
    console.log(result.text);
    return 0;
  }
  const { message, lines } = brokenLines(file, result.errors);
  console.error([message, ...lines].join("\n"));
  return 1;
}

process.exitCode = main(process.argv.slice(2));
