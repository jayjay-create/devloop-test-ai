import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test as base, expect, type Page } from "@playwright/test";

const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
const TODAY = "2026-12-23";

// Two on the nearest day, a long name, a high age, later ones with and
// without a year.
const SOON = `Maximiliane-Friederike; 24.12.1989
Wolfgang; 24.12.1921
Anna; 02.01.
Bartholomäus Schwarzenberger; 05.01.1950
`;
const NOW = `Anna; 23.12.1990
Ben; 23.12.
Cem; 30.12.2000
`;
// Broken lines, one of them a single long word.
const LONG = "Mustermannhausenberger".repeat(3);
const BROKEN = `Anna; 31.02.1990
${LONG}
`;

// Starts --web on a file with this content and gives its address.
const test = base.extend<{ serve: (content: string) => Promise<string> }>({
  serve: async ({ browserName: _ }, use) => {
    const started: { child: ChildProcess; folder: string }[] = [];
    await use(async (content) => {
      const folder = mkdtempSync(join(tmpdir(), "geburtstage-"));
      writeFileSync(join(folder, "geburtstage.txt"), content);
      const child = spawn(process.execPath, [cli, "--web"], {
        cwd: folder,
        env: {
          ...process.env,
          GEBURTSTAGE_HEUTE: TODAY,
          GEBURTSTAGE_PORT: "0",
          GEBURTSTAGE_KEIN_BROWSER: "1",
        },
        stdio: ["ignore", "pipe", "inherit"],
      });
      started.push({ child, folder });
      let stdout = "";
      return new Promise<string>((resolve, reject) => {
        child.on("exit", () => reject(new Error(`no address: ${stdout}`)));
        child.stdout?.on("data", (chunk) => {
          stdout += chunk;
          const found = /http:\/\/[^ ]+\//.exec(stdout);
          if (found) resolve(found[0]);
        });
      });
    });
    for (const { child, folder } of started) {
      child.kill();
      rmSync(folder, { recursive: true, force: true });
    }
  },
});

// Where the two halves lie in the layout, untouched by the tilt of the card.
function halves(page: Page) {
  return page.locator(".front, .inside").evaluateAll((sections) =>
    (sections as HTMLElement[]).map((section) => ({
      left: section.offsetLeft,
      top: section.offsetTop,
      right: section.offsetLeft + section.offsetWidth,
      bottom: section.offsetTop + section.offsetHeight,
    })),
  );
}

// Every run of text on the card that reaches past a side of the window.
function textOutsideWindow(page: Page) {
  return page.locator("main").evaluate((main) => {
    const outside: string[] = [];
    const texts = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(texts.currentNode);
      for (const box of range.getClientRects()) {
        if (box.left < 0 || box.right > document.documentElement.clientWidth) {
          outside.push(texts.currentNode.textContent ?? "");
        }
      }
    }
    return outside;
  });
}

const facts = [
  {
    state: "several on the nearest day",
    content: SOON,
    shown: [
      "Maximiliane-Friederike wird 37.",
      "Wolfgang wird 105.",
      "Donnerstag, 24.12.",
      "Anna",
      "Samstag, 02.01. · in 10 Tagen",
      "Bartholomäus Schwarzenberger",
      "Dienstag, 05.01. · in 13 Tagen · wird 77",
    ],
  },
  {
    state: "a birthday today",
    content: NOW,
    shown: [
      "Heute! Anna wird 36.",
      "Heute! Ben hat Geburtstag.",
      "Mittwoch, 23.12.",
      "Cem",
      "Mittwoch, 30.12. · in 7 Tagen · wird 26",
    ],
  },
  {
    state: "broken lines",
    content: BROKEN,
    shown: [
      "Hoppla!",
      "Bitte korrigiere diese Zeilen in geburtstage.txt:",
      "Zeile 1: diesen Tag gibt es nicht: Anna; 31.02.1990",
      `mit genau einem „;“: ${LONG}`,
    ],
  },
];

for (const { state, content, shown } of facts) {
  test(`at 390 px nothing scrolls sideways and all is visible: ${state}`, async ({
    page,
    serve,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(await serve(content));
    for (const text of shown) {
      await expect(page.getByText(text).first()).toBeVisible();
    }
    expect(await textOutsideWindow(page)).toEqual([]);
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(width).toBeLessThanOrEqual(390);
  });
}

test("at 390 px the halves stand one below the other", async ({
  page,
  serve,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(await serve(SOON));
  const [front, inside] = await halves(page);
  expect(inside.top).toBeGreaterThanOrEqual(front.bottom);
  expect(inside.left).toBe(front.left);
  expect(inside.right).toBe(front.right);
});

test("at 1200 px the halves stand side by side", async ({ page, serve }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(await serve(SOON));
  const [front, inside] = await halves(page);
  expect(inside.left).toBeGreaterThanOrEqual(front.right);
  expect(inside.top).toBe(front.top);
  expect(inside.bottom).toBe(front.bottom);
});

// Every word of a name, or of the sentence about it, that is spread over more
// than one line. A line may break after a hyphen, so each side of it counts as
// a word of its own.
function splitWords(page: Page) {
  return page.locator("h1, li b, .wish").evaluateAll((elements) =>
    elements.flatMap((element) => {
      const split: string[] = [];
      const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) {
        const text = texts.currentNode as Text;
        for (const word of text.data.matchAll(/[^\s-]+-?/g)) {
          const range = document.createRange();
          range.setStart(text, word.index);
          range.setEnd(text, word.index + word[0].length);
          if (range.getClientRects().length > 1) split.push(word[0]);
        }
      }
      return split;
    }),
  );
}

// Names that are hard to fit: capitals, spaces that do not break, and long
// words, on both halves.
const WIDE = `MAXIMILIAN; 24.12.1989
Anna\u00a0Magdalena\u00a0Sophie\u00a0Charlotte; 24.12.
Mustermannhausenberger; 24.12.
Bartholomäus Oberschwarzenbacher; 05.01.1950
SCHWARZENBERGER; 06.01.
`;

// 721 px is the narrowest window with the halves side by side.
for (const width of [320, 390, 721, 1200]) {
  for (const [state, content] of [
    ["everyday names", SOON],
    ["names hard to fit", WIDE],
  ]) {
    test(`at ${width} px no name is broken inside a word: ${state}`, async ({
      page,
      serve,
    }) => {
      // Names are only promised to stay whole with the fonts of a Mac.
      test.skip(process.platform !== "darwin", "needs the fonts of a Mac");
      await page.setViewportSize({ width, height: 800 });
      await page.goto(await serve(content));
      await expect(page.locator("h1").first()).toBeVisible();
      expect(await splitWords(page)).toEqual([]);
    });
  }
}

// The backgrounds of the page, and every text on the card that has less
// contrast than WCAG AA asks for: 3 for large text, else 4.5.
function colours(page: Page) {
  return page.locator("main").evaluate((main) => {
    function luminance(colour: string) {
      const [r, g, b] = (colour.match(/[\d.]+/g) ?? [])
        .map(Number)
        .map((value) => value / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    function behind(element: Element | null): string {
      if (!element) throw new Error("no background");
      const colour = getComputedStyle(element).backgroundColor;
      return colour === "rgba(0, 0, 0, 0)"
        ? behind(element.parentElement)
        : colour;
    }
    const faint: string[] = [];
    const texts = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const element = texts.currentNode.parentElement;
      const text = texts.currentNode.textContent?.trim();
      // Runs of white space between the elements are no text to read.
      if (!element || !text) continue;
      const style = getComputedStyle(element);
      const size = Number.parseFloat(style.fontSize);
      const large =
        size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      const [light, dark] = [
        luminance(style.color),
        luminance(behind(element)),
      ].sort((a, b) => b - a);
      const contrast = (light + 0.05) / (dark + 0.05);
      if (contrast < (large ? 3 : 4.5)) {
        faint.push(`${text}: ${contrast.toFixed(2)}`);
      }
    }
    const half = main.querySelector(".front");
    return {
      faint,
      backgrounds: [behind(document.body), behind(main), behind(half ?? main)],
    };
  });
}

for (const [state, content] of [
  ["several on the nearest day", SOON],
  ["a birthday today", NOW],
  ["nobody", ""],
  ["broken lines", BROKEN],
]) {
  test(`light and dark differ and both stay readable: ${state}`, async ({
    page,
    serve,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(await serve(content));
    const light = await colours(page);
    await page.emulateMedia({ colorScheme: "dark" });
    const dark = await colours(page);
    expect(light.faint, "light").toEqual([]);
    expect(dark.faint, "dark").toEqual([]);
    for (const [i, background] of light.backgrounds.entries()) {
      expect(dark.backgrounds[i]).not.toBe(background);
    }
  });
}

test("confetti falls on a birthday today", async ({ page, serve }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(await serve(NOW));
  await expect(page.locator(".confetti i").first()).toBeVisible();
  // The pieces start above the window and have to come into it.
  await expect(page.locator(".confetti i").first()).toBeInViewport();
});

test("with reduced motion no confetti is shown", async ({ page, serve }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(await serve(NOW));
  await expect(page.locator(".confetti i").first()).toBeAttached();
  for (const piece of await page.locator(".confetti i").all()) {
    await expect(piece).toBeHidden();
  }
});

test("loading the page makes no request to another host", async ({
  page,
  serve,
}) => {
  const url = await serve(NOW);
  const hosts: string[] = [];
  page.on("request", (request) => hosts.push(new URL(request.url()).host));
  await page.goto(url, { waitUntil: "networkidle" });
  expect(hosts.length).toBeGreaterThan(0);
  expect(hosts.filter((host) => host !== new URL(url).host)).toEqual([]);
});

test("the heading of a problem is in the script of the card", async ({
  page,
  serve,
}) => {
  await page.goto(await serve(BROKEN));
  const heading = page.getByRole("heading", { name: "Hoppla!" });
  await expect(heading).toHaveCSS("font-family", /^"Snell Roundhand"/);
  await expect(heading).toHaveCSS("font-weight", "700");
});
