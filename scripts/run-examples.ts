// End-to-end check: send each example prompt to the running app, download every
// STL it offers, and re-check the downloaded file is watertight.
// Usage: npm start (in another shell), then: npm run examples [baseUrl]
import fs from 'node:fs';
import path from 'node:path';
import { checkWatertight } from '../src/lib/geometry';
import { EXAMPLE_PROMPTS } from '../src/lib/spec';
import type { PlanResponse } from '../src/lib/pipeline';

const base = process.argv[2] ?? 'http://localhost:3210';
const outDir = path.join(import.meta.dirname, '..', 'examples-output');
fs.mkdirSync(outDir, { recursive: true });

function readStl(buf: ArrayBuffer) {
  const dv = new DataView(buf);
  const n = dv.getUint32(80, true);
  const map = new Map<string, number>();
  const pos: number[] = [];
  const idx = new Uint32Array(n * 3);
  for (let t = 0; t < n; t++) {
    for (let v = 0; v < 3; v++) {
      const o = 84 + t * 50 + 12 + v * 12;
      const xyz = [dv.getFloat32(o, true), dv.getFloat32(o + 4, true), dv.getFloat32(o + 8, true)];
      const key = xyz.join(',');
      let i = map.get(key);
      if (i === undefined) {
        i = pos.length / 3;
        map.set(key, i);
        pos.push(...xyz);
      }
      idx[t * 3 + v] = i;
    }
  }
  return { positions: new Float32Array(pos), indices: idx, triangles: n };
}

const rows: string[] = ['| # | Prompt | Result | Print parts (size mm, watertight) | Buy items | Time |', '|---|---|---|---|---|---|'];
let failures = 0;
const prompts = [...EXAMPLE_PROMPTS, 'a vase for flowers', 'storage for my screws'];
for (const [i, prompt] of prompts.entries()) {
  const t0 = Date.now();
  const r = (await (await fetch(`${base}/api/plan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: prompt }) })).json()) as PlanResponse;
  if (r.status === 'unsupported' || !r.plan || !r.spec) {
    rows.push(`| ${i + 1} | ${prompt} | ${r.status}: ${r.message} | - | - | ${Date.now() - t0} ms |`);
    if (i < EXAMPLE_PROMPTS.length) failures++;
    continue;
  }
  const partCells: string[] = [];
  for (const p of r.plan.printParts) {
    const res = await fetch(`${base}/api/stl`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ spec: r.spec, part: p.id }) });
    const buf = await res.arrayBuffer();
    const mesh = readStl(buf);
    const w = checkWatertight(mesh);
    if (!w.ok || res.status !== 200) failures++;
    const file = `${String(i + 1).padStart(2, '0')}-${p.id}.stl`;
    fs.writeFileSync(path.join(outDir, file), Buffer.from(buf));
    partCells.push(`${p.qty}x ${p.name} (${p.sizeMm.join('x')}, ${w.ok ? 'yes' : 'NO'}, ${(buf.byteLength / 1024).toFixed(0)} KB)`);
  }
  rows.push(`| ${i + 1} | ${prompt} | ${r.status}: ${r.plan.title} | ${partCells.join('<br>')} | ${r.plan.buyItems.length} | ${Date.now() - t0} ms |`);
}
const md = `# Example prompts, end to end\n\nRun against ${base} on ${new Date().toISOString()}.\nEach STL was downloaded from /api/stl and re-checked: every edge shared by exactly two triangles, positive volume.\n\n${rows.join('\n')}\n\nFailures: ${failures}\n`;
fs.writeFileSync(path.join(import.meta.dirname, '..', 'docs', 'examples-results.md'), md);
console.log(md);
process.exit(failures ? 1 : 0);
