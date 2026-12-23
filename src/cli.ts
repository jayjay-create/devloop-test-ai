#!/usr/bin/env node
import { spawn } from "node:child_process";
import {
  type IsoDay,
  type LineError,
  readUpcoming,
  upcomingBirthdays,
} from "./birthdays.ts";
import { load } from "./load.ts";
import { renderPage } from "./page.ts";
import { type Answer, serve } from "./server.ts";

const DEFAULT_PORT = 4747;

// The local day of the clock, not the UTC day of toISOString().
function localDay(now: Date): IsoDay {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function brokenLines(file: string, errors: LineError[]): string {
  return [
    `Nichts aufgelistet. Bitte korrigiere diese Zeilen in ${file}:`,
    ...errors.map(
      ({ line, content, reason }) => `Zeile ${line}: ${reason}: ${content}`,
    ),
  ].join("\n");
}

// What a request for the page gets; a problem with the file is plain text.
function webAnswer(file: string, isDefault: boolean, today: IsoDay): Answer {
  const type = "text/plain; charset=utf-8";
  const loaded = load(file, isDefault);
  if (!loaded.ok) return { status: 500, type, body: `${loaded.message}\n` };
  const read = readUpcoming(loaded.content, today);
  if (!read.ok) {
    return { status: 500, type, body: `${brokenLines(file, read.errors)}\n` };
  }
  return {
    status: 200,
    type: "text/html; charset=utf-8",
    body: renderPage(read),
  };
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
  console.error(brokenLines(file, result.errors));
  return 1;
}

process.exitCode = main(process.argv.slice(2));
