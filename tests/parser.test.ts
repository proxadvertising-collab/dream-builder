import { describe, expect, it } from 'vitest';
import { normalizeSpec } from '@/lib/normalize';
import { parseLocalSync, extractDims } from '@/lib/parser/local';
import { fromToolInput } from '@/lib/parser/bedrock';
import { FIXTURES } from './fixtures';

describe('local parser fixtures', () => {
  for (const f of FIXTURES) {
    it(f.prompt, () => {
      const r = parseLocalSync(f.prompt);
      expect(r.status).toBe('ok');
      if (r.status === 'unsupported') return;
      const { spec } = normalizeSpec(r.spec);
      expect(spec.family).toBe(f.family);
      const s = spec as unknown as Record<string, unknown>;
      for (const [k, v] of Object.entries(f.expect)) {
        if (k === 'cableHoles') expect((s.cableHoles as unknown[]).length).toBe(v);
        else if (k === 'holeSide') expect((s.cableHoles as { side: string }[])[0].side).toBe(v);
        else if (k === 'holeDiameter') expect((s.cableHoles as { diameter: number }[])[0].diameter).toBe(v);
        else if (typeof v === 'number') expect(s[k]).toBeCloseTo(v, 0);
        else expect(s[k]).toBe(v);
      }
    });
  }
});

describe('out of scope requests', () => {
  it('says "coming soon" for a vase', () => {
    const r = parseLocalSync('a vase for my kitchen table flowers');
    expect(r.status).toBe('unsupported');
  });
  it('says "coming soon" for a phone stand', () => {
    expect(parseLocalSync('a phone stand for my desk').status).toBe('unsupported');
  });
  it('offers the closest match for storage', () => {
    const r = parseLocalSync('storage for my screws and nuts');
    expect(r.status).toBe('closest');
    if (r.status === 'closest') expect(r.spec.family).toBe('organizer');
  });
  it('handles empty input', () => {
    expect(parseLocalSync('').status).toBe('unsupported');
  });
});

describe('dimension reading', () => {
  it('reads cm and inches', () => {
    expect(extractDims('10cm x 6cm x 3cm').triple).toEqual([100, 60, 30]);
    expect(extractDims('4 x 3 inches').pair?.[0]).toBeCloseTo(101.6);
  });
  it('separates a grid from sizes', () => {
    const d = extractDims('drawer 300 x 400 mm, 3 by 4 grid');
    expect(d.grid).toEqual([3, 4]);
    expect(d.pair).toEqual([300, 400]);
  });
});

describe('normalize keeps specs printable', () => {
  it('clamps an enclosure to the print bed', () => {
    const { spec, warnings } = normalizeSpec({ family: 'enclosure', innerWidth: 500, innerDepth: 10, innerHeight: 30 } as never);
    expect((spec as { innerWidth: number }).innerWidth).toBeLessThanOrEqual(220);
    expect((spec as { innerDepth: number }).innerDepth).toBe(20);
    expect(warnings.length).toBe(2);
  });
  it('snaps speaker drivers to supported sizes', () => {
    const { spec } = normalizeSpec({ family: 'speaker', driverInches: 5 } as never);
    expect((spec as { driverInches: number }).driverInches).toBe(5.25);
  });
});

describe('bedrock tool output mapping', () => {
  it('maps a tool answer to a spec', () => {
    const r = fromToolInput({ supported: true, family: 'organizer', title: 'Tray', organizer: { drawerWidth: 200, drawerDepth: 150, cols: 2, rows: 2 } }, 'x');
    expect(r?.status).toBe('ok');
  });
  it('returns null when the model says unsupported', () => {
    expect(fromToolInput({ supported: false }, 'x')).toBeNull();
  });
});
