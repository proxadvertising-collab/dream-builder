import type { BracketSpec, EnclosureSpec, Family, IntentParser, OrganizerSpec, ParseResult, Side, Spec, SpeakerSpec } from '../spec';
import { EXAMPLE_PROMPTS } from '../spec';

// Deterministic, offline parser. It reads plain words and pulls out the object
// family, sizes, counts and features. Bedrock can replace it (see bedrock.ts);
// both feed the same normalizeSpec() so the generators see the same shape.

const WORD_NUM: Record<string, number> = {
  a: 1, an: 1, one: 1, single: 1, two: 2, pair: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

const UNIT = String.raw`(mm|millimet(?:er|re)s?|cm|centimet(?:er|re)s?|in(?:ch|ches)?|"|”)`;
const NUM = String.raw`(\d+(?:\.\d+)?)`;

function toMm(v: number, unit: string | undefined, fallback: 'mm' | 'in' = 'mm'): number {
  const u = (unit ?? fallback).toLowerCase();
  if (u.startsWith('cm') || u.startsWith('centi')) return v * 10;
  if (u.startsWith('in') || u === '"' || u === '”') return v * 25.4;
  return v;
}

function wordsToDigits(t: string): string {
  return t.replace(/\b(an?|one|single|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b(?=\s+(?:\w+\s+)?(?:cable|usb|power|wire|cord|hole|holes|bins?|compartments?|speakers?|drivers?|screw|openings?|ports?))/g,
    (m) => String(WORD_NUM[m] ?? m));
}

interface Dims {
  triple?: [number, number, number];
  pair?: [number, number];
  grid?: [number, number];
  wide?: number;
  deep?: number;
  tall?: number;
  thick?: number;
  diameter?: number;
  liters?: number;
  hasUnits: boolean;
}

export function extractDims(text: string, defaultUnit: 'mm' | 'in' = 'mm'): Dims {
  const t = text.toLowerCase().replace(/×/g, 'x');
  const d: Dims = { hasUnits: false };
  let rest = t;

  // grids like "3 by 4 grid", "2x3" (small whole numbers without units)
  const gridRe = /\b(\d{1,2})\s*(?:x|by)\s*(\d{1,2})\b(?!\s*(?:mm|cm|in|inch|"|\.\d|x\s*\d))/g;
  for (const m of t.matchAll(gridRe)) {
    const a = +m[1], b = +m[2];
    const after = t.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 14);
    const before = t.slice(Math.max(0, (m.index ?? 0) - 4), m.index ?? 0);
    if (a <= 10 && b <= 10 && !/^\s*(mm|cm|in)/.test(after) && !/\d\s*x\s*$/.test(before)) {
      d.grid = [a, b];
      rest = rest.replace(m[0], ' ');
      break;
    }
  }

  const tripleRe = new RegExp(`${NUM}\\s*${UNIT}?\\s*(?:x|by)\\s*${NUM}\\s*${UNIT}?\\s*(?:x|by)\\s*${NUM}\\s*${UNIT}?`);
  const tm = rest.match(tripleRe);
  if (tm) {
    const unit = tm[6] ?? tm[4] ?? tm[2];
    d.hasUnits = !!unit;
    d.triple = [toMm(+tm[1], unit, defaultUnit), toMm(+tm[3], unit, defaultUnit), toMm(+tm[5], unit, defaultUnit)];
    rest = rest.replace(tm[0], ' ');
  } else {
    const pairRe = new RegExp(`${NUM}\\s*${UNIT}?\\s*(?:x|by)\\s*${NUM}\\s*${UNIT}?`);
    const pm = rest.match(pairRe);
    if (pm) {
      const unit = pm[4] ?? pm[2];
      d.hasUnits = !!unit;
      d.pair = [toMm(+pm[1], unit, defaultUnit), toMm(+pm[3], unit, defaultUnit)];
      rest = rest.replace(pm[0], ' ');
    }
  }

  const single = (words: string) =>
    new RegExp(`${NUM}\\s*${UNIT}\\s*(?:-\\s*)?(?:${words})\\b`);
  const pick = (words: string): number | undefined => {
    const m = rest.match(single(words));
    if (!m) return undefined;
    d.hasUnits = true;
    rest = rest.replace(m[0], ' ');
    return toMm(+m[1], m[2], defaultUnit);
  };
  d.thick = pick('thick|thickness');
  d.wide = pick('wide|width|across');
  d.tall = pick('tall|high|height');
  d.deep = pick('deep|depth|long|length');
  d.diameter = pick('diameter|dia|round');
  if (d.diameter === undefined) {
    const dm = rest.match(new RegExp(`${NUM}\\s*${UNIT}\\s+(?:[a-z-]+\\s+){0,2}?(pipe|rod|tube|handle|broom|mop|dowel|bottle|flashlight|torch|cylinder|can|microphone|mic|pole|cable|hose)`));
    if (dm) {
      d.diameter = toMm(+dm[1], dm[2], defaultUnit);
      d.hasUnits = true;
    }
  }
  const lm = t.match(/(\d+(?:\.\d+)?)\s*(?:l|liters?|litres?)\b/);
  if (lm) d.liters = +lm[1];
  return d;
}

const KEYWORDS: Record<Family, [RegExp, number][]> = {
  speaker: [[/\bspeakers?\b/, 3], [/\b(sub)?woofer\b/, 3], [/\bfull[- ]range\b/, 2], [/\bdrivers?\b/, 1], [/\bbookshelf\b/, 1], [/\bcabinet\b/, 1]],
  enclosure: [[/\benclosure\b/, 3], [/\bproject box\b/, 3], [/\bcase\b/, 2], [/\bhousing\b/, 2], [/\bbox\b/, 1], [/\bcontrol box\b/, 2],
    [/\b(raspberry\s*pi|rpi|pi\s*[345]|pi zero|arduino|esp32|esp8266|nodemcu|pcb|circuit board|electronics)\b/, 3]],
  bracket: [[/\bbrackets?\b/, 3], [/\bmount(s|ing)?\b/, 3], [/\bholder\b/, 2], [/\bhooks?\b/, 3], [/\bclips?\b/, 2], [/\bhanger\b/, 2], [/\bl[- ]bracket\b/, 3],
    [/\b(pipe|broom|mop|rod|dowel|handle)\b/, 1], [/\bright angle\b/, 2], [/\bclamp\b/, 2]],
  organizer: [[/\borgani[sz]er\b/, 3], [/\bdrawer\b/, 2], [/\bbins?\b/, 3], [/\btray\b/, 2], [/\bdividers?\b/, 2], [/\bcompartments?\b/, 2], [/\bgrid\b/, 1], [/\bsort(ing|er)?\b/, 1]],
};

// Things people ask for that we do not generate yet.
const NOT_YET: [RegExp, string, Family | null][] = [
  [/\bphone (case|cover)\b/, 'phone cases', null],
  [/\b(vase|figurine|statue|bust|miniature|toy|chess)\b/, 'decorative or sculpted shapes', null],
  [/\b(drone|robot arm|rc car|quadcopter)\b/, 'drones and robots', null],
  [/\b(gear|gearbox|pulley|bearing)\b/, 'gears and moving parts', null],
  [/\b(helmet|cosplay|mask|armor|armour)\b/, 'wearables', null],
  [/\b(chair|table|desk|bed frame|shelving unit)\b(?!\s*drawer)/, 'furniture', null],
  [/\b(lamp shade|lampshade)\b/, 'lamp shades', null],
  [/\b(phone|tablet|laptop|monitor) stand\b/, 'device stands', null],
];

// Weak hints: we can offer the closest family we do build.
const CLOSEST: [RegExp, Family, string][] = [
  [/\b(container|storage|caddy|rack|pen cup|desk tidy)\b/, 'organizer', 'storage'],
  [/\b(cover|shell|casing|junction)\b/, 'enclosure', 'a cover or case'],
  [/\b(soundbar|amp|amplifier|radio|audio)\b/, 'speaker', 'audio gear'],
  [/\b(shelf|hanger|wall|stand)\b/, 'bracket', 'something to hold or hang things'],
];

function scoreFamilies(t: string): [Family, number][] {
  const scores = (Object.keys(KEYWORDS) as Family[]).map((f) => {
    let s = 0;
    for (const [re, w] of KEYWORDS[f]) if (re.test(t)) s += w;
    return [f, s] as [Family, number];
  });
  // "speaker wall mount" is a bracket, "speaker box" is a cabinet
  const sp = scores.find((x) => x[0] === 'speaker')!;
  const br = scores.find((x) => x[0] === 'bracket')!;
  const en = scores.find((x) => x[0] === 'enclosure')!;
  if (sp[1] >= 3 && /\b(mount|bracket|hook|stand)\b/.test(t) && !/\b(cabinet|box|enclosure)\b/.test(t)) br[1] += 3;
  if (sp[1] >= 3 && /\b(box|enclosure|cabinet)\b/.test(t)) en[1] = 0;
  if (/\bdrawer\b/.test(t)) en[1] = Math.max(0, en[1] - 1);
  return scores.sort((a, b) => b[1] - a[1]);
}

function sideNear(t: string, idx: number): Side | undefined {
  const win = t.slice(Math.max(0, idx - 40), idx + 60);
  const m = win.match(/\b(back|rear|front|left|right)\b/);
  if (!m) return undefined;
  return (m[1] === 'rear' ? 'back' : m[1]) as Side;
}

const BOARDS: [RegExp, string, [number, number, number], boolean][] = [
  [/\b(raspberry\s*pi|rpi|pi)\s*5\b/, 'Raspberry Pi 5', [95, 66, 32], true],
  [/\b(raspberry\s*pi|rpi|pi)\s*zero\b/, 'Raspberry Pi Zero', [75, 40, 18], false],
  [/\b(raspberry\s*pi|rpi)\s*[34]?\b|\bpi\s*[34]\b/, 'Raspberry Pi 4', [95, 66, 30], true],
  [/\barduino\s*nano\b/, 'Arduino Nano', [55, 28, 18], false],
  [/\barduino\b/, 'Arduino Uno', [78, 63, 28], false],
  [/\besp8266|nodemcu\b/, 'ESP8266 board', [68, 41, 20], false],
  [/\besp32\b/, 'ESP32 board', [65, 38, 20], false],
];

function parseEnclosure(t: string, notes: string[]): Partial<EnclosureSpec> {
  const d = extractDims(t);
  const spec: Partial<EnclosureSpec> = { family: 'enclosure' };
  const board = BOARDS.find(([re]) => re.test(t));
  if (board) {
    spec.board = board[1];
    [spec.innerWidth, spec.innerDepth, spec.innerHeight] = board[2];
    spec.title = `${board[1]} box`;
    if (board[3]) spec.vents = true;
  }
  if (d.triple) {
    [spec.innerWidth, spec.innerDepth, spec.innerHeight] = d.triple;
    notes.push(`Read ${d.triple.map((v) => Math.round(v)).join(' x ')} mm as the inside size.`);
  } else if (d.pair) {
    [spec.innerWidth, spec.innerDepth] = d.pair;
  }
  if (board && !d.triple && !d.pair)
    notes.push(`Sized to fit your ${board[1]} with room for cables. Mount the board with stick-on standoffs or foam tape.`);
  if (d.wide) spec.innerWidth = d.wide;
  if (d.deep) spec.innerDepth = d.deep;
  if (d.tall) spec.innerHeight = d.tall;
  if (/\b(vent|vents|vented|airflow|cooling|ventilat\w*)\b/.test(t)) spec.vents = true;
  if (/\b(no vents?|sealed|waterproof|water[- ]resistant|splash)\b/.test(t)) {
    spec.vents = false;
    if (/water|splash/.test(t)) notes.push('A printed box is not truly waterproof. Add foam gasket tape under the lid and seal the cable holes.');
  }
  if (/\b(no screws?|snap|friction|press[- ]fit)\b/.test(t)) spec.screwBosses = false;
  if (/\bself[- ]tap\w*|\bno inserts?\b/.test(t)) spec.fastener = 'self-tap';
  if (/\binserts?\b/.test(t) && !/\bno inserts?\b/.test(t)) spec.fastener = 'insert';

  const holes: { side: Side; diameter: number }[] = [];
  const holeRe = /(\d+)?\s*(usb(?:-c)?|power|cable|wire|cord|antenna|sensor)?\s*(?:cable\s*)?(holes?|openings?|ports?|passthrough|grommets?)/g;
  for (const m of t.matchAll(holeRe)) {
    if (!m[1] && !m[2]) continue;
    if (m[2] === undefined && /speaker|port/.test(m[3]) ) continue;
    const count = Math.min(6, m[1] ? +m[1] : 1);
    const kind = m[2] ?? 'cable';
    const diameter = kind.startsWith('usb') ? 12 : kind === 'power' ? 8 : kind === 'antenna' ? 7 : 8;
    const side = sideNear(t, m.index ?? 0) ?? 'back';
    for (let i = 0; i < count; i++) holes.push({ side, diameter });
  }
  const mmHole = t.match(/(\d+(?:\.\d+)?)\s*mm\s+(?:cable\s+)?hole/);
  if (mmHole && holes.length) holes.forEach((h) => (h.diameter = +mmHole[1]));
  if (!holes.length && spec.board) {
    holes.push({ side: 'back', diameter: 10 });
    notes.push('Added one 10 mm cable hole on the back for power.');
  }
  spec.cableHoles = holes;
  if (!spec.innerWidth) notes.push('No size given, so we used a 100 x 60 x 30 mm inside size. Change it below.');
  return spec;
}

function parseBracket(t: string, notes: string[]): Partial<BracketSpec> {
  const d = extractDims(t);
  const spec: Partial<BracketSpec> = { family: 'bracket' };
  if (/\b(hook|hang|hanger|headphones?|coat|towel|bag|leash|keys?)\b/.test(t) && !/\b(pipe|rod|broom|mop|handle|dowel)\b/.test(t)) {
    spec.kind = 'hook';
    const what = t.match(/\b(headphones?|coat|towel|bag|leash|keys?)\b/);
    spec.title = what ? `Hook for ${what[1]}` : 'Wall hook';
    if (d.pair) [spec.legA, spec.legB] = d.pair;
    if (/headphone/.test(t) && !d.pair) {
      spec.legA = 60;
      spec.legB = 45;
    }
  } else if (d.diameter || /\b(pipe|rod|broom|mop|handle|dowel|tube|flashlight|torch|bottle|pole|hose)\b/.test(t)) {
    spec.kind = 'round-holder';
    spec.itemDiameter = d.diameter ?? 25;
    const what = t.match(/\b(broom|mop|pipe|rod|dowel|flashlight|torch|bottle|pole|hose)\b/);
    const thing = what ? (/broom|mop/.test(what[1]) ? `${what[1]} handle` : what[1]) : 'round item';
    spec.title = `Wall clip for a ${Math.round(spec.itemDiameter)} mm ${thing}`;
    if (!d.diameter) notes.push('No diameter given, so we used 25 mm. Measure your item and change it below.');
  } else {
    spec.kind = 'l-bracket';
    const shelf = /\bshelf|shelves\b/.test(t);
    spec.title = shelf ? 'Shelf bracket' : 'L bracket';
    if (d.pair) [spec.legA, spec.legB] = d.pair;
    else if (d.triple) [spec.legA, spec.legB, spec.width] = d.triple;
    else if (shelf) {
      spec.legA = 150;
      spec.legB = 120;
    }
    if (shelf) {
      spec.width = spec.width ?? 30;
      spec.thickness = 6;
      spec.gusset = true;
    }
    if (/\b(gusset|strong|sturdy|heavy|support rib|rib|reinforced)\b/.test(t)) spec.gusset = true;
  }
  if (d.wide) spec.width = d.wide;
  if (d.thick) spec.thickness = d.thick;
  if (d.tall && spec.kind !== 'round-holder') spec.legA = d.tall;
  if (/\b(heavy|strong|sturdy)\b/.test(t) && !d.thick) spec.thickness = Math.max(spec.thickness ?? 5, 6);
  return spec;
}

function bestGrid(n: number, w: number, d: number): [number, number] {
  let best: [number, number] = [n, 1];
  let score = Infinity;
  for (let c = 1; c <= n; c++) {
    if (n % c) continue;
    const r = n / c;
    const s = Math.abs(w / c - d / r);
    if (s < score) {
      score = s;
      best = [c, r];
    }
  }
  return best;
}

function parseOrganizer(t: string, notes: string[]): Partial<OrganizerSpec> {
  const unit = /\binch(es)?\b|"/.test(t) && !/\bmm\b|\bcm\b/.test(t) ? 'in' : 'mm';
  const d = extractDims(t, unit);
  const spec: Partial<OrganizerSpec> = { family: 'organizer' };
  if (d.triple) [spec.drawerWidth, spec.drawerDepth, spec.height] = d.triple;
  else if (d.pair) [spec.drawerWidth, spec.drawerDepth] = d.pair;
  if (d.wide) spec.drawerWidth = d.wide;
  if (d.tall ?? d.deep) spec.height = d.tall ?? d.deep;
  if (d.grid) [spec.cols, spec.rows] = d.grid;
  else {
    const n = t.match(/(\d+)\s*(?:bins?|compartments?|sections?|cells?|slots?)/);
    if (n) [spec.cols, spec.rows] = bestGrid(Math.min(40, +n[1]), spec.drawerWidth ?? 200, spec.drawerDepth ?? 150);
  }
  spec.mode = /\bbins?\b/.test(t) ? 'bins' : 'tray';
  spec.title = spec.mode === 'bins' ? 'Drawer bins' : 'Drawer organizer tray';
  if (!spec.drawerWidth) notes.push('No drawer size given, so we used 200 x 150 mm. Measure the inside of your drawer and change it below.');
  else notes.push('Sizes are read as the inside of the drawer. The organizer is made 1 mm smaller so it drops in.');
  return spec;
}

function parseSpeaker(t: string, notes: string[]): Partial<SpeakerSpec> {
  const spec: Partial<SpeakerSpec> = { family: 'speaker' };
  const m =
    t.match(/(\d+(?:\.\d+)?)\s*(?:"|”|-?\s*inch(?:es)?|in\b)\s*(?:[a-z-]+\s+){0,2}?(?:driver|speaker|woofer|subwoofer|full[- ]range)/) ??
    t.match(/(\d+(?:\.\d+)?)\s*(?:"|”|-?\s*inch(?:es)?|in\b)/);
  const mm = t.match(/(\d{2,3})\s*mm\s*(?:[a-z-]+\s+){0,2}?(?:driver|speaker|woofer)/);
  if (m) spec.driverInches = +m[1];
  else if (mm) spec.driverInches = +mm[1] / 25.4;
  else if (/\bsubwoofer\b/.test(t)) spec.driverInches = 6.5;
  else if (/\b(small|tiny|mini|desk)\b/.test(t)) spec.driverInches = 3;
  if (!spec.driverInches) notes.push('No driver size given, so we used a 4 inch driver.');
  const l = extractDims(t).liters;
  if (l) spec.volumeLiters = l;
  spec.ported = /\b(ported|port|bass reflex|reflex|vented)\b/.test(t) || (/\bsubwoofer\b/.test(t) && !/\bsealed\b/.test(t));
  if (/\b(sealed|closed|acoustic suspension)\b/.test(t)) spec.ported = false;
  spec.pair = /\b(pair|stereo|two speakers|2 speakers|left and right|set of two)\b/.test(t);
  const size = spec.driverInches ? `${Math.round(spec.driverInches * 100) / 100} inch` : '4 inch';
  spec.title = `${size} ${spec.ported ? 'ported' : 'sealed'} speaker${spec.pair ? ' pair' : ''}`;
  return spec;
}

function buildFor(f: Family, t: string, notes: string[]): Partial<Spec> {
  switch (f) {
    case 'enclosure':
      return parseEnclosure(t, notes);
    case 'bracket':
      return parseBracket(t, notes);
    case 'organizer':
      return parseOrganizer(t, notes);
    case 'speaker':
      return parseSpeaker(t, notes);
  }
}

export function parseLocalSync(input: string): ParseResult {
  const raw = (input ?? '').trim().slice(0, 600);
  if (raw.length < 3) {
    return { status: 'unsupported', message: 'Tell us what you want to make, in a sentence or two.', suggestions: EXAMPLE_PROMPTS.slice(0, 4) };
  }
  const t = wordsToDigits(raw.toLowerCase());
  const notes: string[] = [];
  const scores = scoreFamilies(t);
  const [top, topScore] = scores[0];
  const notYet = NOT_YET.find(([re]) => re.test(t));
  if (notYet && topScore < 3) {
    return {
      status: 'unsupported',
      message: `We can't make ${notYet[1]} yet. Right now we build boxes and enclosures, mounts and brackets, drawer organizers and speaker cabinets. More kinds of objects are coming soon.`,
      suggestions: EXAMPLE_PROMPTS.filter((_, i) => i % 3 === 0),
    };
  }
  if (topScore >= 2 || (topScore >= 1 && scores[1][1] === 0 && !notYet)) {
    return { status: 'ok', spec: buildFor(top, t, notes) as Spec, notes };
  }
  const near = CLOSEST.find(([re]) => re.test(t));
  if (near) {
    const [, fam, what] = near;
    return {
      status: 'closest',
      asked: raw,
      message: `We don't build ${what} as its own type yet. Here is the closest thing we make reliably. Adjust the sizes below, or try a different description.`,
      spec: buildFor(fam, t, notes) as Spec,
      notes,
    };
  }
  return {
    status: 'unsupported',
    message:
      "We couldn't match that to something we can make yet. Right now we build boxes and enclosures, mounts and brackets, drawer organizers and speaker cabinets. More are coming soon.",
    suggestions: EXAMPLE_PROMPTS.filter((_, i) => i % 3 === 0),
  };
}

export const localParser: IntentParser = {
  name: 'local',
  parse: async (text) => parseLocalSync(text),
};
