import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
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

function folderWith(files: Record<string, string>): string {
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

test("a line it cannot read fails the run and lists nothing", () => {
  const folder = folderWith({
    "geburtstage.txt": "Anna; 24.12.1989\nBen 30.12.2000\n",
  });
  const { status, stdout } = run(folder, [], {
    GEBURTSTAGE_HEUTE: "2026-12-23",
  });
  assert.deepEqual({ status, stdout }, { status: 1, stdout: "" });
});
