import { BED, BracketSpec, EnclosureSpec, OrganizerSpec, Side, Spec, SpeakerSpec } from './spec';

// Clamp and fill any spec (from the local parser, Bedrock, or the Adjust form)
// so the generators only ever see values they handle reliably.

const SIDES: Side[] = ['front', 'back', 'left', 'right'];
export const DRIVER_SIZES = [2, 3, 4, 5.25, 6.5];

function num(v: unknown, fallback: number): number {
  const n = typeof v === 'string' ? parseFloat(v) : (v as number);
  return Number.isFinite(n) ? n : fallback;
}
function clamp(v: number, lo: number, hi: number, label: string, warn: string[]): number {
  if (v < lo) {
    warn.push(`${label} raised to ${lo} mm (smallest we can print reliably).`);
    return lo;
  }
  if (v > hi) {
    warn.push(`${label} lowered to ${hi} mm to fit a 220 x 220 x 250 mm printer.`);
    return hi;
  }
  return Math.round(v * 10) / 10;
}
function int(v: unknown, fallback: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, Math.round(num(v, fallback))));
}
function str(v: unknown, fallback: string): string {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : fallback;
}

export function normalizeSpec(input: Partial<Spec> & { family: Spec['family'] }): { spec: Spec; warnings: string[] } {
  const w: string[] = [];
  const s = input as Record<string, unknown>;
  switch (input.family) {
    case 'enclosure': {
      const wall = clamp(num(s.wall, 2.4), 1.6, 4, 'Wall', w);
      const maxXY = BED.x - 2 * wall - 1;
      const holes = Array.isArray(s.cableHoles) ? (s.cableHoles as unknown[]) : [];
      const spec: EnclosureSpec = {
        family: 'enclosure',
        title: str(s.title, 'Project box'),
        innerWidth: clamp(num(s.innerWidth, 100), 20, maxXY, 'Inside width', w),
        innerDepth: clamp(num(s.innerDepth, 60), 20, maxXY, 'Inside depth', w),
        innerHeight: clamp(num(s.innerHeight, 30), 12, 150, 'Inside height', w),
        wall,
        screwBosses: s.screwBosses !== false,
        fastener: s.fastener === 'self-tap' ? 'self-tap' : 'insert',
        cableHoles: holes.slice(0, 6).map((h) => {
          const o = (h ?? {}) as Record<string, unknown>;
          const side = SIDES.includes(o.side as Side) ? (o.side as Side) : 'back';
          return { side, diameter: Math.min(25, Math.max(3, num(o.diameter, 8))) };
        }),
        vents: !!s.vents,
        board: typeof s.board === 'string' ? s.board : undefined,
      };
      if (holes.length > 6) w.push('Only the first 6 cable holes were kept.');
      // a hole must fit inside the wall height
      const maxHole = spec.innerHeight - 4;
      spec.cableHoles.forEach((h) => {
        if (h.diameter > maxHole) {
          h.diameter = Math.max(3, maxHole);
          w.push(`A cable hole was made smaller (${h.diameter} mm) to fit the wall height.`);
        }
      });
      return { spec, warnings: w };
    }
    case 'bracket': {
      const kind = (['l-bracket', 'round-holder', 'hook'] as const).includes(s.kind as never)
        ? (s.kind as BracketSpec['kind'])
        : 'l-bracket';
      const spec: BracketSpec = {
        family: 'bracket',
        title: str(s.title, kind === 'round-holder' ? 'Round item holder' : kind === 'hook' ? 'Wall hook' : 'L bracket'),
        kind,
        width: clamp(num(s.width, kind === 'round-holder' ? 20 : 25), 10, 120, 'Width', w),
        legA: clamp(num(s.legA, kind === 'hook' ? 60 : 60), 20, 200, 'Wall leg', w),
        legB: clamp(num(s.legB, kind === 'hook' ? 40 : 60), 15, 200, 'Arm', w),
        thickness: clamp(num(s.thickness, kind === 'l-bracket' ? 5 : 4), 3, 12, 'Thickness', w),
        gusset: !!s.gusset,
        holeDiameter: clamp(num(s.holeDiameter, 4.5), 3, 8, 'Screw hole', w),
        itemDiameter: clamp(num(s.itemDiameter, 25), 6, 120, 'Item diameter', w),
      };
      return { spec, warnings: w };
    }
    case 'organizer': {
      const spec: OrganizerSpec = {
        family: 'organizer',
        title: str(s.title, 'Drawer organizer'),
        drawerWidth: clamp(num(s.drawerWidth, 200), 40, 800, 'Drawer width', w),
        drawerDepth: clamp(num(s.drawerDepth, 150), 40, 800, 'Drawer depth', w),
        height: clamp(num(s.height, 40), 10, 120, 'Height', w),
        cols: int(s.cols, 2, 1, 10),
        rows: int(s.rows, 2, 1, 10),
        mode: s.mode === 'bins' ? 'bins' : 'tray',
        wall: clamp(num(s.wall, 1.6), 1.2, 3, 'Wall', w),
      };
      if (spec.mode === 'tray' && (spec.drawerWidth > BED.x - 2 || spec.drawerDepth > BED.y - 2)) {
        spec.mode = 'bins';
        w.push('The drawer is bigger than the print bed, so it is split into separate bins.');
        if (spec.title === 'Drawer organizer tray') spec.title = 'Drawer bins';
      }
      const cellW = spec.drawerWidth / spec.cols;
      const cellD = spec.drawerDepth / spec.rows;
      if (spec.mode === 'bins' && (cellW > BED.x || cellD > BED.y)) {
        spec.cols = Math.max(spec.cols, Math.ceil(spec.drawerWidth / (BED.x - 2)));
        spec.rows = Math.max(spec.rows, Math.ceil(spec.drawerDepth / (BED.y - 2)));
        w.push(`Grid changed to ${spec.cols} x ${spec.rows} so each bin fits the print bed.`);
      }
      return { spec, warnings: w };
    }
    case 'speaker': {
      const want = num(s.driverInches, 4);
      const driverInches = DRIVER_SIZES.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
      if (driverInches !== want) w.push(`Driver size set to the nearest size we support: ${driverInches} inch.`);
      const defaults: Record<number, number> = { 2: 0.4, 3: 1.0, 4: 2.5, 5.25: 5, 6.5: 8 };
      const spec: SpeakerSpec = {
        family: 'speaker',
        title: str(s.title, `${driverInches} inch speaker cabinet`),
        driverInches,
        volumeLiters: Math.min(9, Math.max(0.2, num(s.volumeLiters, defaults[driverInches]))),
        ported: !!s.ported,
        wall: clamp(num(s.wall, 3), 2.4, 5, 'Wall', w),
        pair: !!s.pair,
      };
      return { spec, warnings: w };
    }
  }
}
