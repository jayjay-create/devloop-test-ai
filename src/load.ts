import { isUtf8 } from "node:buffer";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export type Loaded =
  { ok: true; content: string } | { ok: false; message: string };

function missingMessage(
  file: string,
  isDefault: boolean,
  command: string,
): string {
  if (isDefault) {
    return `Die Datei ${resolve(file)} fehlt. Lege sie an, eine Person je Zeile („Name; TT.MM.JJJJ“), oder nenne eine andere: ${command} <Datei>`;
  }
  return `Die Datei ${file} gibt es nicht. Prüfe den Pfad; er gilt ab dem aktuellen Verzeichnis.`;
}

// isDefault: nobody named the file, so a missing one is to be created.
// command: what takes another file, for the message that offers it.
export function load(
  file: string,
  isDefault: boolean,
  command = "geburtstage",
): Loaded {
  let bytes: Buffer;
  try {
    bytes = readFileSync(file);
  } catch (error) {
    const message =
      (error as NodeJS.ErrnoException).code === "ENOENT"
        ? missingMessage(file, isDefault, command)
        : `Die Datei ${file} lässt sich nicht lesen. Ist es eine Datei, und darfst du sie lesen?`;
    return { ok: false, message };
  }
  // Without this check a wrong byte silently becomes "�".
  if (!isUtf8(bytes)) {
    return {
      ok: false,
      message: `Die Datei ${file} ist nicht in UTF-8 gespeichert. Speichere sie in UTF-8 neu.`,
    };
  }
  return { ok: true, content: bytes.toString("utf8") };
}
