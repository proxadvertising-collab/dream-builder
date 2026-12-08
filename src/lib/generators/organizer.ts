import type { Manifold } from 'manifold-3d';
import { Kit } from '../geometry';
import type { OrganizerSpec } from '../spec';
import type { GenerationResult } from './types';

const FLOOR = 1.2;
const FIT = 1.0; // total gap so it drops into the drawer

export function generateOrganizer(k: Kit, s: OrganizerSpec): GenerationResult {
  return s.mode === 'tray' ? tray(k, s) : bins(k, s);
}

function tray(k: Kit, s: OrganizerSpec): GenerationResult {
  const W = s.drawerWidth - FIT;
  const D = s.drawerDepth - FIT;
  const H = s.height;
  const t = s.wall;
  const outer = k.roundedBox(W, D, H, 4);
  const cavity = k.roundedBox(W - 2 * t, D - 2 * t, H, Math.max(0.5, 4 - t), [t, t, FLOOR]);
  const dividers: Manifold[] = [];
  const cw = (W - 2 * t) / s.cols;
  const cd = (D - 2 * t) / s.rows;
  for (let i = 1; i < s.cols; i++) dividers.push(k.box(t, D - t, H - 0.01, [t + i * cw - t / 2, t / 2, 0]));
  for (let j = 1; j < s.rows; j++) dividers.push(k.box(W - t, t, H - 0.01, [t / 2, t + j * cd - t / 2, 0]));
  const m = k.union(k.sub(outer, cavity), ...dividers);
  return {
    parts: [
      {
        id: 'tray',
        name: `Drawer tray, ${s.cols} x ${s.rows} grid`,
        qty: 1,
        mesh: k.toMesh(k.placeOnBed(m)),
        printNote: 'Print open side up. 2 walls, 15% infill is plenty.',
      },
    ],
    facts: { outside: `${W} x ${D} x ${H} mm`, compartments: s.cols * s.rows, compartment: `${(cw - t).toFixed(1)} x ${(cd - t).toFixed(1)} mm` },
    warnings: [],
  };
}

function bins(k: Kit, s: OrganizerSpec): GenerationResult {
  const gap = 0.6;
  const bw = s.drawerWidth / s.cols - gap;
  const bd = s.drawerDepth / s.rows - gap;
  const t = s.wall;
  const r = Math.min(4, bw / 4, bd / 4);
  const outer = k.roundedBox(bw, bd, s.height, r);
  const cavity = k.roundedBox(bw - 2 * t, bd - 2 * t, s.height, Math.max(0.5, r - t), [t, t, FLOOR]);
  const m = k.sub(outer, cavity);
  const n = s.cols * s.rows;
  return {
    parts: [
      {
        id: 'bin',
        name: 'Bin',
        qty: n,
        mesh: k.toMesh(k.placeOnBed(m)),
        printNote: `Print ${n} copies, open side up. Most slicers let you set the copy count when you load the file.`,
      },
    ],
    facts: { bin: `${bw.toFixed(1)} x ${bd.toFixed(1)} x ${s.height} mm`, bins: n, grid: `${s.cols} x ${s.rows}` },
    warnings: [],
  };
}
