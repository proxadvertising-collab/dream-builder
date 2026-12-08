import { describe, expect, it } from 'vitest';
import { bounds, checkWatertight, toBinaryStl } from '@/lib/geometry';
import { generate } from '@/lib/generators';
import { speakerLayout } from '@/lib/generators/speaker';
import { normalizeSpec } from '@/lib/normalize';
import type { Spec } from '@/lib/spec';

async function gen(input: Record<string, unknown>) {
  const { spec } = normalizeSpec(input as unknown as Spec);
  return { spec, out: await generate(spec) };
}

function assertPrintable(out: Awaited<ReturnType<typeof generate>>) {
  expect(out.parts.length).toBeGreaterThan(0);
  for (const p of out.parts) {
    const w = checkWatertight(p.mesh);
    expect(w.badEdges, `${p.id} open edges`).toBe(0);
    expect(w.ok, `${p.id} watertight`).toBe(true);
    const stl = toBinaryStl(p.mesh);
    expect(stl.byteLength).toBe(84 + 50 * w.triangles);
    expect(w.triangles).toBeGreaterThan(10);
    const b = bounds(p.mesh);
    expect(b.min[2]).toBeCloseTo(0, 3); // flat on the bed
    expect(b.size[0]).toBeLessThanOrEqual(220);
    expect(b.size[1]).toBeLessThanOrEqual(220);
    expect(b.size[2]).toBeLessThanOrEqual(250);
  }
}

describe('enclosure', () => {
  it('outside = inside + 2 walls, lid matches', async () => {
    const { out } = await gen({ family: 'enclosure', innerWidth: 120, innerDepth: 80, innerHeight: 40, wall: 2.4, vents: true, cableHoles: [{ side: 'left', diameter: 12 }] });
    assertPrintable(out);
    const base = bounds(out.parts[0].mesh).size;
    expect(base[0]).toBeCloseTo(124.8, 0);
    expect(base[1]).toBeCloseTo(84.8, 0);
    expect(base[2]).toBeCloseTo(42, 0);
    const lid = bounds(out.parts[1].mesh).size;
    expect(lid[0]).toBeCloseTo(124.8, 0);
    expect(lid[2]).toBeCloseTo(6, 0);
  });
  it('holes remove material', async () => {
    const a = await gen({ family: 'enclosure', innerWidth: 80, innerDepth: 60, innerHeight: 30, cableHoles: [] });
    const b = await gen({ family: 'enclosure', innerWidth: 80, innerDepth: 60, innerHeight: 30, cableHoles: [{ side: 'back', diameter: 10 }] });
    expect(checkWatertight(b.out.parts[0].mesh).volume).toBeLessThan(checkWatertight(a.out.parts[0].mesh).volume);
  });
  it('works without screw posts', async () => {
    const { out } = await gen({ family: 'enclosure', innerWidth: 50, innerDepth: 30, innerHeight: 15, screwBosses: false });
    assertPrintable(out);
  });
});

describe('bracket', () => {
  it('l-bracket legs match', async () => {
    const { out } = await gen({ family: 'bracket', kind: 'l-bracket', legA: 150, legB: 120, width: 30, gusset: true });
    assertPrintable(out);
    expect(bounds(out.parts[0].mesh).size).toEqual([120, 150, 30]);
    expect(out.facts.screwHoles).toBe(8);
  });
  it('round holder fits the item', async () => {
    const { out } = await gen({ family: 'bracket', kind: 'round-holder', itemDiameter: 32, width: 20 });
    assertPrintable(out);
    expect(bounds(out.parts[0].mesh).size[2]).toBeCloseTo(20, 1);
  });
  it('hook', async () => {
    const { out } = await gen({ family: 'bracket', kind: 'hook', legA: 60, legB: 45, width: 25 });
    assertPrintable(out);
    expect(bounds(out.parts[0].mesh).size).toEqual([45, 60, 25]);
  });
});

describe('organizer', () => {
  it('tray fits inside the drawer', async () => {
    const { out } = await gen({ family: 'organizer', drawerWidth: 200, drawerDepth: 150, height: 40, cols: 2, rows: 3, mode: 'tray' });
    assertPrintable(out);
    expect(bounds(out.parts[0].mesh).size).toEqual([199, 149, 40]);
  });
  it('large drawer becomes bins that fill it', async () => {
    const { spec, out } = await gen({ family: 'organizer', drawerWidth: 300, drawerDepth: 400, height: 50, cols: 3, rows: 4 });
    assertPrintable(out);
    expect((spec as { mode: string }).mode).toBe('bins');
    expect(out.parts[0].qty).toBe(12);
    const [w, d] = bounds(out.parts[0].mesh).size;
    expect(w * 3).toBeLessThanOrEqual(300);
    expect(d * 4).toBeLessThanOrEqual(400);
  });
});

describe('speaker', () => {
  for (const size of [2, 3, 4, 5.25, 6.5]) {
    for (const ported of [false, true]) {
      it(`${size} inch ${ported ? 'ported' : 'sealed'}`, async () => {
        const { spec, out } = await gen({ family: 'speaker', driverInches: size, ported });
        assertPrintable(out);
        const L = speakerLayout(spec as never);
        // inside volume is close to the target unless the printer forced it smaller
        expect(L.volume).toBeGreaterThan(0.15);
        if (ported && L.port) expect(L.port.len).toBeLessThan(L.idepth);
      });
    }
  }
});
