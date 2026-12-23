import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

// Spawned as the file itself, the way the linked command runs: shebang and mode.
const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
const folders: string[] = [];

after(() => {
  for (const folder of folders)
    rmSync(folder, { recursive: true, force: true });
});

function folderWith(files: Record<string, string | Buffer>): string {
  const folder = mkdtempSync(join(tmpdir(), "geburtstage-"));
  folders.push(folder);
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(folder, name), content);
  }
  return folder;
}

function run(
  cwd: string,
  args: string[],
  env: Record<string, string | undefined>,
) {
  const { status, stdout, stderr } = spawnSync(cli, args, {
    cwd,
    env: { ...process.env, ...env },
    encoding: "utf8",
  });
  return { status, stdout, stderr };
}

test("without an argument it reads geburtstage.txt of the current directory", () => {
  const folder = folderWith({
    "geburtstage.txt": "Ben; 08.06.2000\nAnna; 02.06.1989\n",
  });
  assert.deepEqual(run(folder, [], { GEBURTSTAGE_HEUTE: "2030-06-01" }), {
    status: 0,
    stdout: "02.06. (morgen)  Anna wird 41\n08.06. (in 7 Tagen)  Ben wird 30\n",
    stderr: "",
  });
});

test("with an argument it reads that file, relative to the current directory", () => {
  const folder = folderWith({
    "geburtstage.txt": "Falsch; 23.12.1990\n",
    "freunde.txt": "Anna; 24.12.1989\n",
  });
  assert.deepEqual(
    run(folder, ["freunde.txt"], { GEBURTSTAGE_HEUTE: "2026-12-23" }),
    { status: 0, stdout: "24.12. (morgen)  Anna wird 37\n", stderr: "" },
  );
});

test("without GEBURTSTAGE_HEUTE the local day of the clock counts", () => {
  // Fixed offsets far from UTC, picked so that the local day is not UTC's.
  const [zone, offset] =
    new Date().getUTCHours() >= 12
      ? ["Pacific/Kiritimati", 14]
      : ["Etc/GMT+12", -12];
  const there = new Date(Date.now() + offset * 3_600_000);
  const day = String(there.getUTCDate()).padStart(2, "0");
  const month = String(there.getUTCMonth() + 1).padStart(2, "0");
  const folder = folderWith({
    "geburtstage.txt": `Anna; ${day}.${month}.2000\n`,
  });
  const { status, stdout } = run(folder, [], {
    TZ: String(zone),
    GEBURTSTAGE_HEUTE: undefined,
  });
  assert.equal(status, 0);
  assert.match(stdout, / \(heute\) {2}Anna wird /);
});

test("a broken file lists nothing and names every broken line", () => {
  const folder = folderWith({
    "geburtstage.txt": "Anna; 24.12.1989\nBen; 31.02.1990\nCem 30.12.2000\n",
  });
  assert.deepEqual(run(folder, [], { GEBURTSTAGE_HEUTE: "2026-12-23" }), {
    status: 1,
    stdout: "",
    stderr: [
      "Nichts aufgelistet. Bitte korrigiere diese Zeilen in geburtstage.txt:",
      "Zeile 2: diesen Tag gibt es nicht: Ben; 31.02.1990",
      "Zeile 3: erwartet wird „Name; TT.MM.JJJJ“ mit genau einem „;“: Cem 30.12.2000",
      "",
    ].join("\n"),
  });
});

test("a broken argument file is named as typed", () => {
  const folder = folderWith({ "freunde.txt": "Cem 30.12.2000\n" });
  const { stderr } = run(folder, ["freunde.txt"], {
    GEBURTSTAGE_HEUTE: "2026-12-23",
  });
  assert.match(stderr, /diese Zeilen in freunde\.txt:/);
});

test("a missing default file says to create it or name one", () => {
  const folder = realpathSync(folderWith({}));
  assert.deepEqual(run(folder, [], { GEBURTSTAGE_HEUTE: "2026-12-23" }), {
    status: 1,
    stdout: "",
    stderr: `Die Datei ${join(folder, "geburtstage.txt")} fehlt. Lege sie an, eine Person je Zeile („Name; TT.MM.JJJJ“), oder nenne eine andere: geburtstage <Datei>\n`,
  });
});

test("a missing argument path is named and says to check it", () => {
  const folder = folderWith({ "geburtstage.txt": "Anna; 24.12.1989\n" });
  assert.deepEqual(
    run(folder, ["weg/freunde.txt"], { GEBURTSTAGE_HEUTE: "2026-12-23" }),
    {
      status: 1,
      stdout: "",
      stderr:
        "Die Datei weg/freunde.txt gibt es nicht. Prüfe den Pfad; er gilt ab dem aktuellen Verzeichnis.\n",
    },
  );
});

test("a file that cannot be read gets a message", () => {
  const folder = folderWith({});
  mkdirSync(join(folder, "geburtstage.txt"));
  assert.deepEqual(run(folder, [], { GEBURTSTAGE_HEUTE: "2026-12-23" }), {
    status: 1,
    stdout: "",
    stderr:
      "Die Datei geburtstage.txt lässt sich nicht lesen. Ist es eine Datei, und darfst du sie lesen?\n",
  });
});

test("a file that is not UTF-8 gets a message and no list", () => {
  // "Jörg" as Latin-1 saves it: ö is the single byte F6.
  const latin1 = Buffer.from("Jörg; 24.12.1989\n", "latin1");
  const folder = folderWith({ "geburtstage.txt": latin1 });
  assert.deepEqual(run(folder, [], { GEBURTSTAGE_HEUTE: "2026-12-23" }), {
    status: 1,
    stdout: "",
    stderr:
      "Die Datei geburtstage.txt ist nicht in UTF-8 gespeichert. Speichere sie in UTF-8 neu.\n",
  });
});

const usage = "Aufruf: geburtstage [Datei]\n";

test("two arguments are a wrong call and get the usage", () => {
  const folder = folderWith({ "geburtstage.txt": "Anna; 24.12.1989\n" });
  assert.deepEqual(
    run(folder, ["geburtstage.txt", "noch.txt"], {
      GEBURTSTAGE_HEUTE: "2026-12-23",
    }),
    { status: 2, stdout: "", stderr: usage },
  );
});

test("an invalid GEBURTSTAGE_HEUTE is a wrong call", () => {
  const folder = folderWith({ "geburtstage.txt": "Anna; 24.12.1989\n" });
  for (const today of ["2026-02-30", "morgen", ""]) {
    assert.deepEqual(
      run(folder, [], { GEBURTSTAGE_HEUTE: today }),
      {
        status: 2,
        stdout: "",
        stderr: `GEBURTSTAGE_HEUTE ist kein Tag in der Form JJJJ-MM-TT: „${today}“\n`,
      },
      today,
    );
  }
});
