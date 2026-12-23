import {
  distanceLabel,
  type IsoDay,
  NOBODY,
  type Upcoming,
  WINDOW_DAYS,
} from "./birthdays.ts";

const WEEKDAYS = [
  "Sonntag",
  "Montag",
  "Dienstag",
  "Mittwoch",
  "Donnerstag",
  "Freitag",
  "Samstag",
];

const STYLE = `
*{box-sizing:border-box;margin:0;padding:0}
svg{display:block;max-width:100%}
body{--table:#66735f;--paper:#fff5e4;--ink:#33201a;--red:#e2402a;--sand:#d9c29a;--green:#178a5a;min-height:100vh;overflow-x:hidden;display:grid;place-items:center;padding:40px 16px;background:var(--table);color:var(--ink);font-family:Cochin,Baskerville,Georgia,serif}
.card{display:grid;grid-template-columns:1fr 1fr;width:min(980px,100%);background:var(--paper);box-shadow:0 30px 50px -20px #0009;transform:rotate(-.6deg)}
.card.empty{display:block;padding:64px 36px;text-align:center;font-size:28px}
.front,.inside{padding:40px 36px;min-width:0;overflow-wrap:anywhere;container-type:inline-size}
.front{background:linear-gradient(90deg,transparent 92%,#0002);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px}
.front.now{background:var(--sand);--red:#9a4a32;--balloon:var(--red)}
.lead{font-size:24px;font-style:italic}
h1{font:700 max(20px,min(clamp(64px,10vw,116px),100cqi / var(--fit)))/1.05 "Snell Roundhand","Apple Chancery",cursive;color:var(--red);max-width:100%}
.wish{font-size:max(18px,min(28px,100cqi / var(--fit)));line-height:1.3}
.date{font-size:19px}
.inside{background:linear-gradient(90deg,#0001,transparent 10%)}
h2{font:700 34px "Snell Roundhand","Apple Chancery",cursive;color:var(--green);margin-bottom:8px}
li{list-style:none;padding:16px 0;border-bottom:2px dotted color-mix(in srgb,var(--sand) 70%,transparent)}
li b{display:block;font:700 max(20px,min(34px,100cqi / var(--fit))) "Snell Roundhand","Apple Chancery",cursive}
li span{font-size:18px}
.confetti{position:fixed;inset:0;pointer-events:none;overflow:hidden}
.confetti i{position:absolute;top:-20px;width:10px;height:16px;animation:fall 3.5s linear forwards}
@keyframes fall{to{transform:translateY(110vh) rotate(720deg)}}
@media(max-width:720px){
.card{grid-template-columns:1fr;transform:none}
.front,.inside{padding:32px 20px}
.front{background:linear-gradient(transparent 92%,#0002)}
.inside{background:linear-gradient(#0001,transparent 40px)}
}
@media(prefers-color-scheme:dark){
body{--table:#252c22;--paper:#2f2924;--ink:#f3e6d0;--red:#ff7a62;--green:#5fd09a}
.front.now{background:#4a3d27;--red:#f0a586}
}
@media(prefers-reduced-motion:reduce){.confetti{display:none}}
`;

// Kept apart, so that the card with the birthdays stays byte for byte.
// Without --fit the browser drops the whole font of the heading.
const PROBLEM_STYLE = `
.card.problem{display:block;width:min(720px,100%);padding:48px 36px;text-align:center;font-size:22px;line-height:1.5;overflow-wrap:anywhere}
.card.problem h1{--fit:1;font-size:64px;margin-bottom:16px}
.card.problem ul{margin-top:16px;text-align:left}
@media(max-width:720px){.card.problem{padding:32px 20px}}
`;

// Names, lines and file names come from outside and must never become markup.
function escapeHtml(text: string): string {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return text.replace(/[&<>"']/g, (char) => entities[char]);
}

// "Samstag, 26.12."
function dateLabel(date: IsoDay): string {
  const [, month, day] = date.split("-");
  const weekday = WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
  return `${weekday}, ${day}.${month}.`;
}

// One candle per year, in rows of 19 so that a high age still fits.
function cake(age: number): string {
  const perRow = 19;
  const rows = Math.ceil(age / perRow);
  const candles: string[] = [];
  for (let i = 0; i < age; i++) {
    const row = Math.floor(i / perRow);
    const inRow = Math.min(age - row * perRow, perRow);
    const x = 200 - (inRow - 1) * 8 + (i % perRow) * 16 + (row % 2) * 8;
    const y = 74 - row * 30;
    const colour = ["#7ee0c3", "#fff3f0", "#4a9bff"][i % 3];
    // Back to front: a higher row is drawn first, so no flame is covered.
    candles.unshift(
      `<rect class="candle" x="${x - 3}" y="${y}" width="6" height="30" fill="${colour}"/><ellipse class="flame" cx="${x}" cy="${y - 7}" rx="4" ry="7" fill="#ffc62e" stroke="#c4361f" stroke-width="1.5"/>`,
    );
  }
  const top = Math.min(0, 58 - (rows - 1) * 30);
  const label = age === 1 ? "Torte mit 1 Kerze" : `Torte mit ${age} Kerzen`;
  return `<svg viewBox="0 ${top} 400 ${230 - top}" width="380" role="img" aria-label="${label}">${candles.join("")}
<rect x="40" y="102" width="320" height="56" rx="10" fill="#a9804f"/><rect x="24" y="152" width="352" height="66" rx="10" fill="#ff7a5c"/>
<path d="M40 112q0-12 14-12h292q14 0 14 12v8q-16 22-32 0-16 30-32 0-16 18-32 0-16 30-32 0-16 18-32 0-16 30-32 0-16 18-32 0-16 30-32 0-16 18-32 0-16 16-32 0z" fill="#fff3f0"/>
<rect x="6" y="216" width="388" height="10" rx="5" fill="#4a0a2c"/></svg>`;
}

function balloon(x: number, y: number, colour: string, tilt: number): string {
  return `<g transform="rotate(${tilt} ${x} ${y})"><path d="M${x} ${y + 48}Q${x - 14} ${y + 110} 150 236" fill="none" stroke="currentColor" stroke-width="2"/><ellipse cx="${x}" cy="${y}" rx="40" ry="48" fill="${colour}"/><ellipse cx="${x - 14}" cy="${y - 18}" rx="9" ry="14" fill="#fff" opacity=".45"/></g>`;
}

const BALLOONS = `<svg viewBox="0 0 300 240" width="300" role="img" aria-label="Luftballons">${balloon(82, 80, "var(--balloon,var(--sand))", -14)}${balloon(218, 84, "#178a5a", 14)}${balloon(150, 56, "#6d5a7e", 0)}</svg>`;

// Spaces that do not break would hold several words on one line.
function breakable(name: string): string {
  return name.replace(/[\u00a0\u2007\u202f]/g, " ");
}

// How wide a letter is in ems, on the generous side for the Mac fonts of the
// style. With other fonts a name can still break inside a word.
function ems(letter: string): number {
  if (/[MW]/.test(letter)) return 1.1;
  if (/[mw]/.test(letter)) return 0.85;
  if (/\p{Lu}/u.test(letter)) return 1;
  if (/[\p{Script=Latin}\p{P}]/u.test(letter)) return 0.6;
  return 1.1;
}

// The width of the widest word of a name in ems, so that the style can shrink
// the name until that word fits on one line. A line may break after a hyphen.
function fit(name: string): string {
  const words = name.match(/[^\s-]+-?/g) ?? [];
  const widths = words.map((word) =>
    [...word].reduce((sum, letter) => sum + ems(letter), 0.2),
  );
  return `--fit:${Math.max(1, ...widths).toFixed(2)}`;
}

// The large half: everybody who celebrates on the nearest day.
function front(nearest: Upcoming[]): string {
  const { days } = nearest[0];
  const label = distanceLabel(days);
  const when = label[0].toUpperCase() + label.slice(1);
  const verb = nearest.length === 1 ? "feiert" : "feiern";
  const people = nearest.map(({ name, date, age }) => {
    const shown = escapeHtml(breakable(name));
    const turns = age ? `wird ${age}` : "hat Geburtstag";
    return `<h1 style="${fit(breakable(name))}">${shown}</h1>
${age ? cake(age) : BALLOONS}
<p class="wish" style="${fit(breakable(name))}">${days === 0 ? "Heute! " : ""}${shown} ${turns}.</p>
<p class="date">${dateLabel(date)}</p>`;
  });
  return `<section class="front${days === 0 ? " now" : ""}">
<p class="lead">${when} ${verb}</p>
${people.join("\n")}
</section>`;
}

// The other half: everybody after the nearest day, nearest first.
function inside(later: Upcoming[]): string {
  const items = later.map(({ name, date, days, age }) => {
    const facts = [dateLabel(date), distanceLabel(days)];
    if (age) facts.push(`wird ${age}`);
    return `<li><b style="${fit(breakable(name))}">${escapeHtml(breakable(name))}</b><span>${facts.join(" · ")}</span></li>`;
  });
  const content =
    items.length > 0
      ? `<ul>${items.join("")}</ul>`
      : `<p>Sonst hat in den nächsten ${WINDOW_DAYS} Tagen niemand Geburtstag.</p>`;
  return `<section class="inside">
<h2>Und danach</h2>
${content}
</section>`;
}

function confetti(): string {
  const colours = ["var(--sand)", "#ff4f86", "#7ee0c3", "#4a9bff"];
  const pieces = Array.from(
    { length: 90 },
    (_, i) =>
      `<i style="left:${(i * 37) % 100}%;background:${colours[i % 4]};animation-delay:${(i % 30) / 10}s"></i>`,
  );
  return `<div class="confetti" aria-hidden="true">${pieces.join("")}</div>`;
}

function card(entries: Upcoming[]): string {
  if (entries.length === 0) {
    return `<main class="card empty"><p>${NOBODY}</p></main>`;
  }
  // The entries come nearest first, so the nearest day leads the list.
  const nearest = entries.filter((entry) => entry.days === entries[0].days);
  const today = nearest[0].days === 0 ? confetti() : "";
  return `<main class="card">
${front(nearest)}
${inside(entries.slice(nearest.length))}
</main>${today}`;
}

// Why there are no birthdays to show.
function problem({ message, lines = [] }: Problem): string {
  const items = lines.map((line) => `<li>${escapeHtml(line)}</li>`);
  const list = items.length > 0 ? `\n<ul>${items.join("")}</ul>` : "";
  return `<main class="card problem">
<h1>Hoppla!</h1>
<p>${escapeHtml(message)}</p>${list}
</main>`;
}

// lines: the broken lines, each with its number and reason.
export type Problem = { message: string; lines?: string[] };

// The whole page: inline CSS and SVG, no script, nothing from elsewhere.
export function renderPage(view: { entries: Upcoming[] } | Problem): string {
  const [style, body] =
    "entries" in view
      ? [STYLE, card(view.entries)]
      : [STYLE + PROBLEM_STYLE, problem(view)];
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Geburtstage</title>
<style>${style}</style>
</head>
<body>
${body}
</body>
</html>
`;
}
