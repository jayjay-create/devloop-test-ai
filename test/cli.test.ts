import assert from "node:assert/strict";
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { request } from "node:http";
import { type AddressInfo, connect, createServer } from "node:net";
import { networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

// Spawned as the file itself, the way the linked command runs: shebang and mode.
const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
const folders: string[] = [];

const servers: ChildProcess[] = [];

after(() => {
  for (const server of servers) server.kill("SIGKILL");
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
    env: { ...process.env, GEBURTSTAGE_KEIN_BROWSER: "1", ...env },
    encoding: "utf8",
    // A call that wrongly starts the server must not hang the tests.
    timeout: 10_000,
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

const usage = "Aufruf: geburtstage [--web] [Datei]\n";

test("two arguments are a wrong call and get the usage", () => {
  const folder = folderWith({ "geburtstage.txt": "Anna; 24.12.1989\n" });
  assert.deepEqual(
    run(folder, ["geburtstage.txt", "noch.txt"], {
      GEBURTSTAGE_HEUTE: "2026-12-23",
    }),
    { status: 2, stdout: "", stderr: usage },
  );
});

test("the usage comes for a wrong call with --web too", () => {
  const folder = folderWith({ "geburtstage.txt": "Anna; 24.12.1989\n" });
  for (const args of [
    ["--web", "geburtstage.txt", "noch.txt"],
    ["geburtstage.txt", "--web"],
  ]) {
    assert.deepEqual(
      run(folder, args, { GEBURTSTAGE_HEUTE: "2026-12-23" }),
      { status: 2, stdout: "", stderr: usage },
      args.join(" "),
    );
  }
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

// Starts --web and waits for the printed address. The system picks the port,
// and no browser opens unless a test says otherwise.
async function serve(
  cwd: string,
  args: string[] = [],
  env: Record<string, string | undefined> = {},
) {
  const child = spawn(cli, ["--web", ...args], {
    cwd,
    env: {
      ...process.env,
      GEBURTSTAGE_HEUTE: "2026-12-23",
      GEBURTSTAGE_PORT: "0",
      GEBURTSTAGE_KEIN_BROWSER: "1",
      ...env,
    },
  });
  servers.push(child);
  let stdout = "";
  let stderr = "";
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  const url = await new Promise<string>((resolve, reject) => {
    const giveUp = () => reject(new Error(`no address: ${stdout}${stderr}`));
    const timer = setTimeout(giveUp, 10_000);
    child.on("exit", giveUp);
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      const found = /http:\/\/[^ ]+\//.exec(stdout);
      if (!found) return;
      clearTimeout(timer);
      resolve(found[0]);
    });
  });
  return { child, url, port: Number(new URL(url).port) };
}

// node:http, because fetch does not let a test set the Host header.
function get(port: number, path = "/", headers: Record<string, string> = {}) {
  return new Promise<{ status?: number; type?: string; body: string }>(
    (resolve, reject) => {
      request({ host: "127.0.0.1", port, path, headers }, (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          body += chunk;
        });
        response.on("end", () =>
          resolve({
            status: response.statusCode,
            type: response.headers["content-type"],
            body,
          }),
        );
      })
        .on("error", reject)
        .end();
    },
  );
}

function reaches(host: string, port: number) {
  return new Promise<boolean>((resolve) => {
    const socket = connect({ host, port, timeout: 1000 });
    const end = (reached: boolean) => {
      socket.destroy();
      resolve(reached);
    };
    socket.on("connect", () => end(true));
    socket.on("timeout", () => end(false));
    socket.on("error", () => end(false));
  });
}

test("--web prints the address and serves the card of geburtstage.txt", async () => {
  const folder = folderWith({ "geburtstage.txt": "Anna; 02.06.1989\n" });
  // A day far from the real one, so that only GEBURTSTAGE_HEUTE explains it.
  const { url, port } = await serve(folder, [], {
    GEBURTSTAGE_HEUTE: "2030-06-01",
  });
  assert.equal(url, `http://127.0.0.1:${port}/`);
  const page = await get(port);
  assert.equal(page.status, 200);
  assert.equal(page.type, "text/html; charset=utf-8");
  assert.match(page.body, /Morgen feiert[\s\S]*Anna wird 41/);
});

test("--web with a file serves that file", async () => {
  const folder = folderWith({
    "geburtstage.txt": "Falsch; 23.12.1990\n",
    "freunde.txt": "Anna; 24.12.1989\n",
  });
  const { port } = await serve(folder, ["freunde.txt"]);
  const { body } = await get(port);
  assert.match(body, /Anna wird 37/);
  assert.doesNotMatch(body, /Falsch/);
});

test("without GEBURTSTAGE_PORT the page is on port 4747", async (context) => {
  const free = await new Promise<boolean>((resolve) => {
    const probe = createServer()
      .on("error", () => resolve(false))
      .listen(4747, "127.0.0.1", () => probe.close(() => resolve(true)));
  });
  if (!free) return context.skip("port 4747 is in use");
  const folder = folderWith({ "geburtstage.txt": "" });
  const { child, url } = await serve(folder, [], {
    GEBURTSTAGE_PORT: undefined,
  });
  assert.equal(url, "http://127.0.0.1:4747/");
  child.kill();
});

test("the page is served on 127.0.0.1 only", async () => {
  const folder = folderWith({ "geburtstage.txt": "" });
  const { port } = await serve(folder);
  const others = Object.values(networkInterfaces())
    .flatMap((addresses) => addresses ?? [])
    .filter((address) => address.family === "IPv4" && !address.internal)
    .map((address) => address.address);
  assert.equal(await reaches("127.0.0.1", port), true);
  for (const host of ["::1", ...others]) {
    assert.equal(await reaches(host, port), false, "another address answers");
  }
});

test("only / answers, other paths are 404", async () => {
  const folder = folderWith({ "geburtstage.txt": "Anna; 24.12.1989\n" });
  const { port } = await serve(folder);
  assert.equal((await get(port, "/")).status, 200);
  for (const path of ["/x", "/geburtstage.txt", "/favicon.ico", "//"]) {
    const answer = await get(port, path);
    assert.equal(answer.status, 404, path);
    assert.doesNotMatch(answer.body, /Anna/);
  }
});

test("a foreign Host header is refused", async () => {
  const folder = folderWith({ "geburtstage.txt": "Anna; 24.12.1989\n" });
  const { port } = await serve(folder);
  for (const host of [
    "evil.example",
    `evil.example:${port}`,
    `127.0.0.1.evil.example:${port}`,
  ]) {
    const answer = await get(port, "/", { host });
    assert.equal(answer.status, 403, host);
    assert.doesNotMatch(answer.body, /Anna/);
  }
  const local = await get(port, "/", { host: `localhost:${port}` });
  assert.equal(local.status, 200);
});

test("a reload shows the change of the file, which is never written", async () => {
  const folder = folderWith({ "geburtstage.txt": "Anna; 24.12.1989\n" });
  const file = join(folder, "geburtstage.txt");
  const { port } = await serve(folder);
  assert.match((await get(port)).body, /Anna/);
  assert.equal(readFileSync(file, "utf8"), "Anna; 24.12.1989\n");
  writeFileSync(file, "Berta; 24.12.1989\n");
  const { body } = await get(port);
  assert.match(body, /Berta/);
  assert.doesNotMatch(body, /Anna/);
  assert.equal(readFileSync(file, "utf8"), "Berta; 24.12.1989\n");
});

test("a reload shows the current day", async () => {
  // A preloaded module stands in for the clock: it reads the time from a file.
  const folder = folderWith({
    "geburtstage.txt": "Anna; 24.12.1989\n",
    clock: "2026-12-23T12:00:00",
    "clock.mjs": `import { readFileSync } from "node:fs";
globalThis.Date = class extends Date {
  constructor(...args) {
    super(...(args.length ? args : [readFileSync("clock", "utf8")]));
  }
};
`,
  });
  const { port } = await serve(folder, [], {
    GEBURTSTAGE_HEUTE: undefined,
    NODE_OPTIONS: `--import=${join(folder, "clock.mjs")}`,
  });
  assert.match((await get(port)).body, /Morgen feiert/);
  writeFileSync(join(folder, "clock"), "2026-12-24T12:00:00");
  assert.match((await get(port)).body, /Heute feiert/);
});

// Stands in for the opener of the system and notes what it was called with.
function fakeOpener() {
  const bin = folderWith({});
  const note = join(bin, "opened");
  for (const name of ["open", "xdg-open"]) {
    writeFileSync(join(bin, name), `#!/bin/sh\necho "$@" >> "${note}"\n`);
    chmodSync(join(bin, name), 0o755);
  }
  return { note, path: `${bin}:${process.env.PATH}` };
}

test("--web opens the browser with the address", async () => {
  const { note, path } = fakeOpener();
  const { url } = await serve(folderWith({ "geburtstage.txt": "" }), [], {
    PATH: path,
    GEBURTSTAGE_KEIN_BROWSER: undefined,
  });
  for (let i = 0; i < 100 && !existsSync(note); i++) await sleep(50);
  await sleep(100);
  assert.equal(readFileSync(note, "utf8"), `${url}\n`);
});

test("GEBURTSTAGE_KEIN_BROWSER=1 keeps the browser closed", async () => {
  const { note, path } = fakeOpener();
  await serve(folderWith({ "geburtstage.txt": "" }), [], { PATH: path });
  await sleep(500);
  assert.equal(existsSync(note), false);
});

test("a browser that cannot be opened is not an error", async () => {
  // Node alone on the PATH: there is no opener to call.
  const bin = folderWith({});
  symlinkSync(process.execPath, join(bin, "node"));
  const { child, port } = await serve(
    folderWith({ "geburtstage.txt": "" }),
    [],
    { PATH: bin, GEBURTSTAGE_KEIN_BROWSER: undefined },
  );
  await sleep(300);
  assert.equal((await get(port)).status, 200);
  assert.equal(child.exitCode, null);
});

test("Ctrl+C ends the server", async () => {
  const { child, port } = await serve(folderWith({ "geburtstage.txt": "" }));
  const ended = new Promise((resolve) => child.on("exit", resolve));
  child.kill("SIGINT");
  const waited = await Promise.race([
    ended.then(() => true),
    sleep(5000, false, { ref: false }),
  ]);
  assert.equal(waited, true);
  assert.equal(await reaches("127.0.0.1", port), false);
});

test("--web shows a missing file on the page, and a reload the card", async () => {
  const folder = folderWith({});
  const { child, port } = await serve(folder, ["freunde.txt"]);
  const missing = await get(port);
  assert.equal(missing.type, "text/html; charset=utf-8");
  assert.match(missing.body, /<main class="card problem">/);
  assert.match(missing.body, /Die Datei freunde\.txt gibt es nicht\./);
  // Time for a server that ends after its answer to be gone.
  await sleep(200);
  assert.equal(child.exitCode, null);
  writeFileSync(join(folder, "freunde.txt"), "Anna; 24.12.1989\n");
  const fixed = await get(port);
  assert.equal(fixed.status, 200);
  assert.match(fixed.body, /Anna wird 37/);
  assert.doesNotMatch(fixed.body, /gibt es nicht/);
});

test("--web says how to name another file for the page", async () => {
  const { port } = await serve(folderWith({}));
  const { body } = await get(port);
  assert.match(body, /oder nenne eine andere: geburtstage --web &lt;Datei&gt;/);
});

test("--web shows the message of an unreadable or non-UTF-8 file", async () => {
  const unreadable = folderWith({});
  mkdirSync(join(unreadable, "geburtstage.txt"));
  // "Jörg" as Latin-1 saves it: ö is the single byte F6.
  const latin1 = folderWith({
    "geburtstage.txt": Buffer.from("Jörg; 24.12.1989\n", "latin1"),
  });
  for (const [folder, message] of [
    [unreadable, "Die Datei geburtstage.txt lässt sich nicht lesen."],
    [latin1, "Die Datei geburtstage.txt ist nicht in UTF-8 gespeichert."],
  ]) {
    const { port } = await serve(folder);
    const { type, body } = await get(port);
    assert.equal(type, "text/html; charset=utf-8", message);
    assert.ok(body.includes(message), message);
    assert.doesNotMatch(body, /wird 37/, message);
    // The server is still there for the reload after the fix.
    await sleep(200);
    assert.equal((await get(port)).body, body, message);
  }
});

test("--web lists broken lines and shows no birthdays", async () => {
  const folder = folderWith({
    "geburtstage.txt": "Anna; 24.12.1989\nBen; 31.02.1990\nCem 30.12.2000\n",
  });
  const { port } = await serve(folder);
  const { type, body } = await get(port);
  assert.equal(type, "text/html; charset=utf-8");
  assert.match(body, /diese Zeilen in geburtstage\.txt:/);
  assert.match(
    body,
    /<li>Zeile 2: diesen Tag gibt es nicht: Ben; 31\.02\.1990<\/li>/,
  );
  assert.match(
    body,
    /<li>Zeile 3: erwartet wird „Name; TT\.MM\.JJJJ“ mit genau einem „;“: Cem 30\.12\.2000<\/li>/,
  );
  assert.doesNotMatch(body, /Anna|wird 37/);
  await sleep(200);
  writeFileSync(join(folder, "geburtstage.txt"), "Anna; 24.12.1989\n");
  assert.match((await get(port)).body, /Anna wird 37/);
});

test("a busy address gets a message and exit code 1", async () => {
  const holder = createServer();
  await new Promise<void>((resolve) => holder.listen(0, "127.0.0.1", resolve));
  const { port } = holder.address() as AddressInfo;
  const { note, path } = fakeOpener();
  const result = run(folderWith({ "geburtstage.txt": "" }), ["--web"], {
    GEBURTSTAGE_HEUTE: "2026-12-23",
    GEBURTSTAGE_PORT: String(port),
    GEBURTSTAGE_KEIN_BROWSER: undefined,
    PATH: path,
  });
  holder.close();
  assert.deepEqual(result, {
    status: 1,
    stdout: "",
    stderr: `Die Adresse http://127.0.0.1:${port}/ ist belegt. Läuft die Karte schon? Dann öffne die Adresse, oder beende das laufende Programm mit Strg+C und starte neu.\n`,
  });
  // Nothing was opened: whatever answers there is not this card.
  await sleep(300);
  assert.equal(existsSync(note), false);
});
