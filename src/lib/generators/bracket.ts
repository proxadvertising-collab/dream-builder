import type { Manifold } from 'manifold-3d';
import { Kit, screwHole } from '../geometry';
import type { BracketSpec } from '../spec';
import type { GenerationResult } from './types';

// Brackets are drawn as a 2D profile and extruded by the width, so they print
// lying on their side with layer lines running along the load path.

export function generateBracket(k: Kit, s: BracketSpec): GenerationResult {
  if (s.kind === 'round-holder') return roundHolder(k, s);
  if (s.kind === 'hook') return hook(k, s);
  return lBracket(k, s);
}

function lBracket(k: Kit, s: BracketSpec): GenerationResult {
  const T = s.thickness;
  const A = s.legA; // wall leg (y)
  const B = s.legB; // shelf leg (x)
  const W = s.width;
  const f = Math.min(5, (Math.min(A, B) - T) / 3); // inside fillet chamfer
  const body = k.prism(
    [[0, 0], [B, 0], [B, T], [T + f, T], [T, T + f], [T, A], [0, A]],
    W,
  );
  const parts: Manifold[] = [body];
  const gusset = s.gusset && W >= 20;
  if (gusset) {
    const g = 0.8 * Math.min(A, B) - T;
    const gT = Math.max(4, T);
    parts.push(k.prism([[T - 0.5, T - 0.5], [T + g, T - 0.5], [T - 0.5, T + g]], gT, W / 2 - gT / 2));
  }
  let m = parts.length > 1 ? k.union(...parts) : body;
  const zs = gusset ? [W * 0.2, W * 0.8] : [W / 2];
  const along = (len: number) => {
    const n = len >= 70 ? 2 : 1;
    const start = T + f + s.holeDiameter;
    const span = len - start - s.holeDiameter;
    return Array.from({ length: n }, (_, i) => start + (span * (i + 0.5)) / n);
  };
  const holes: Manifold[] = [];
  // wall leg: screw head on the inside face (x = T)
  for (const y of along(A)) for (const z of zs) holes.push(screwHole(k, 'x', 0, T, s.holeDiameter, [y, z], 'end'));
  // shelf leg: screw from below, head on y = 0
  for (const x of along(B)) for (const z of zs) holes.push(screwHole(k, 'y', 0, T, s.holeDiameter, [x, z], 'start'));
  m = k.sub(m, ...holes);
  const warnings = s.gusset && !gusset ? ['Gusset left out: the bracket must be at least 20 mm wide for one.'] : [];
  return {
    parts: [
      {
        id: 'bracket',
        name: gusset ? 'Bracket with support rib' : 'L bracket',
        qty: 1,
        mesh: k.toMesh(k.placeOnBed(m)),
        printNote: 'Print lying on its side, exactly as the file is oriented, for the strongest layers. 4 walls, 40% infill.',
      },
    ],
    facts: { legs: `${A} x ${B} mm`, width: `${W} mm`, thickness: `${T} mm`, screwHoles: holes.length },
    warnings,
  };
}

function roundHolder(k: Kit, s: BracketSpec): GenerationResult {
  const d = s.itemDiameter;
  const T = s.thickness;
  const ringT = Math.min(5, Math.max(2.5, d * 0.1));
  const R = d / 2 + ringT;
  const cy = T + R - 0.6;
  const earW = Math.max(12, s.holeDiameter * 3);
  const pw = 2 * R + 2 * earW;
  const w = k.w;
  let cs = k.own(w.CrossSection.square([pw, T])).translate([-pw / 2, 0]);
  k.own(cs);
  const ring = k.own(k.own(k.own(w.CrossSection.circle(R, 96)).subtract(k.own(w.CrossSection.circle(d / 2, 96)))).translate([0, cy]));
  cs = k.own(cs.add(ring));
  // snap opening narrower than the item so it clicks in and stays
  const gap = 0.8 * d;
  cs = k.own(cs.subtract(k.own(k.own(w.CrossSection.square([gap, R + 2])).translate([-gap / 2, cy]))));
  // also clear the inside of the ring so nothing from the plate intrudes
  cs = k.own(cs.subtract(k.own(k.own(w.CrossSection.circle(d / 2, 96)).translate([0, cy]))));
  let m = k.own(cs.extrude(s.width));
  const holes = [-1, 1].map((sg) => screwHole(k, 'y', 0, T, s.holeDiameter, [sg * (R + earW / 2), s.width / 2], 'end'));
  m = k.sub(m, ...holes);
  return {
    parts: [
      {
        id: 'holder',
        name: `Clip for ${d} mm round item`,
        qty: 1,
        mesh: k.toMesh(k.placeOnBed(m)),
        printNote: 'Print flat, as oriented. PETG flexes better than PLA for a snap clip.',
      },
    ],
    facts: { fits: `${d} mm diameter`, opening: `${gap.toFixed(1)} mm snap opening`, width: `${s.width} mm` },
    warnings: [],
  };
}

function hook(k: Kit, s: BracketSpec): GenerationResult {
  const T = s.thickness;
  const H = s.legA;
  const L = s.legB;
  const tip = Math.min(15, Math.max(8, L * 0.3));
  const m0 = k.prism(
    [[0, 0], [L, 0], [L, T + tip], [L - T, T + tip], [L - T, T], [T, T], [T, H], [0, H]],
    s.width,
  );
  const ys = H >= 60 ? [H - 12, H / 2 + 6] : [H - 12];
  const holes = ys.map((y) => screwHole(k, 'x', 0, T, s.holeDiameter, [y, s.width / 2], 'end'));
  const m = k.sub(m0, ...holes);
  return {
    parts: [
      {
        id: 'hook',
        name: 'Wall hook',
        qty: 1,
        mesh: k.toMesh(k.placeOnBed(m)),
        printNote: 'Print lying on its side, as oriented. 4 walls, 40% infill.',
      },
    ],
    facts: { height: `${H} mm`, reach: `${L} mm`, width: `${s.width} mm` },
    warnings: [],
  };
}
