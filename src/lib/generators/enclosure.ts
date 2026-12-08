import type { Manifold } from 'manifold-3d';
import { Kit, axisCyl } from '../geometry';
import type { EnclosureSpec, Side } from '../spec';
import { defaultShell, makeBase, makeLid } from './shell';
import type { GenerationResult } from './types';

export function generateEnclosure(k: Kit, s: EnclosureSpec): GenerationResult {
  const warnings: string[] = [];
  const o = defaultShell({
    iw: s.innerWidth,
    id: s.innerDepth,
    ih: s.innerHeight,
    wall: s.wall,
    bosses: s.screwBosses,
    bossHoleD: s.fastener === 'insert' ? 4.0 : 2.6,
    bossHoleDepth: s.fastener === 'insert' ? 6 : 10,
  });
  const t = o.wall;
  const W = o.iw + 2 * t;
  const D = o.id + 2 * t;
  const cuts: Manifold[] = [];

  // cable holes, spread evenly along each side
  const bySide = new Map<Side, number[]>();
  for (const h of s.cableHoles) bySide.set(h.side, [...(bySide.get(h.side) ?? []), h.diameter]);
  for (const [side, diams] of bySide) {
    const alongX = side === 'front' || side === 'back';
    const inner = alongX ? o.iw : o.id;
    const margin = s.screwBosses ? 2 * o.bossR + 2 : 4;
    const span = inner - 2 * margin;
    diams.forEach((d, i) => {
      const along = t + margin + (span * (i + 1)) / (diams.length + 1);
      const zMax = o.floor + o.ih - o.lipH - 1 - d / 2;
      const z = Math.max(o.floor + d / 2 + 1, Math.min(o.floor + d / 2 + 4, zMax));
      if (alongX) {
        const y = side === 'front' ? -1 : D - t - 1;
        cuts.push(axisCyl(k, 'y', t + 2, d / 2, d / 2, [along, y, z]));
      } else {
        const x = side === 'left' ? -1 : W - t - 1;
        cuts.push(axisCyl(k, 'x', t + 2, d / 2, d / 2, [x, along, z]));
      }
    });
  }

  // vent slots on the left and right walls, kept above the cable holes and below the lid lip
  let ventCount = 0;
  if (s.vents) {
    const sides: Side[] = (['left', 'right'] as Side[]).filter((sd) => !bySide.has(sd));
    const ventSides = sides.length ? sides : (['left', 'right'] as Side[]);
    const zLo = o.floor + Math.max(4, o.ih * 0.4);
    const zHi = o.floor + o.ih - o.lipH - 2;
    const hs = Math.min(20, zHi - zLo);
    if (hs >= 3) {
      const n = Math.max(1, Math.floor((o.id - 4 * o.bossR - 8) / 6));
      const start = t + (o.id - (n - 1) * 6) / 2;
      for (const sd of ventSides) {
        const x = sd === 'left' ? -1 : W - t - 1;
        for (let i = 0; i < n; i++) cuts.push(k.box(t + 2, 2.2, hs, [x, start + i * 6 - 1.1, zLo]));
        ventCount += n;
      }
    } else warnings.push('The box is too short for vent slots, so they were left out.');
  }

  let base = makeBase(k, o);
  if (cuts.length) base = k.sub(base, ...cuts);
  const lid = makeLid(k, o);

  return {
    parts: [
      { id: 'base', name: 'Box base', qty: 1, mesh: k.toMesh(k.placeOnBed(base)), printNote: 'Print open side up. No supports needed.' },
      { id: 'lid', name: 'Lid', qty: 1, mesh: k.toMesh(k.placeOnBed(lid)), printNote: 'Print flat side down, lip facing up. No supports needed.' },
    ],
    facts: {
      outside: `${W.toFixed(1)} x ${D.toFixed(1)} x ${(o.ih + o.floor + o.lidT).toFixed(1)} mm with lid`,
      wall: `${t} mm`,
      cableHoles: s.cableHoles.length,
      ventSlots: ventCount,
    },
    warnings,
  };
}
