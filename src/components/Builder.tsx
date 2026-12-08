'use client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import type { PlanResponse } from '@/lib/pipeline';
import { EXAMPLE_PROMPTS, FAMILY_LABEL, type Spec } from '@/lib/spec';

const Viewer = dynamic(() => import('./Viewer'), { ssr: false, loading: () => <div className="viewer" /> });

type Field = { key: string; label: string; kind: 'num' | 'bool' | 'select'; options?: (string | number)[]; when?: (s: Spec) => boolean };

const FIELDS: Record<Spec['family'], Field[]> = {
  enclosure: [
    { key: 'innerWidth', label: 'Inside width (mm)', kind: 'num' },
    { key: 'innerDepth', label: 'Inside depth (mm)', kind: 'num' },
    { key: 'innerHeight', label: 'Inside height (mm)', kind: 'num' },
    { key: 'wall', label: 'Wall (mm)', kind: 'num' },
    { key: 'screwBosses', label: 'Screw-down lid', kind: 'bool' },
    { key: 'vents', label: 'Vent slots', kind: 'bool' },
  ],
  bracket: [
    { key: 'kind', label: 'Type', kind: 'select', options: ['l-bracket', 'round-holder', 'hook'] },
    { key: 'legA', label: 'Wall leg / height (mm)', kind: 'num', when: (s) => (s as { kind: string }).kind !== 'round-holder' },
    { key: 'legB', label: 'Arm / reach (mm)', kind: 'num', when: (s) => (s as { kind: string }).kind !== 'round-holder' },
    { key: 'itemDiameter', label: 'Item diameter (mm)', kind: 'num', when: (s) => (s as { kind: string }).kind === 'round-holder' },
    { key: 'width', label: 'Width (mm)', kind: 'num' },
    { key: 'thickness', label: 'Thickness (mm)', kind: 'num' },
    { key: 'gusset', label: 'Support rib', kind: 'bool', when: (s) => (s as { kind: string }).kind === 'l-bracket' },
  ],
  organizer: [
    { key: 'drawerWidth', label: 'Drawer width (mm)', kind: 'num' },
    { key: 'drawerDepth', label: 'Drawer depth (mm)', kind: 'num' },
    { key: 'height', label: 'Height (mm)', kind: 'num' },
    { key: 'cols', label: 'Columns', kind: 'num' },
    { key: 'rows', label: 'Rows', kind: 'num' },
    { key: 'mode', label: 'Style', kind: 'select', options: ['tray', 'bins'] },
  ],
  speaker: [
    { key: 'driverInches', label: 'Driver size (inches)', kind: 'select', options: [2, 3, 4, 5.25, 6.5] },
    { key: 'volumeLiters', label: 'Inside volume (liters)', kind: 'num' },
    { key: 'ported', label: 'Bass port', kind: 'bool' },
    { key: 'pair', label: 'Make a pair', kind: 'bool' },
  ],
};

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw new Error((e as { error?: string }).error ?? `Request failed (${r.status})`);
  }
  return (url.endsWith('stl') ? r.arrayBuffer() : r.json()) as Promise<T>;
}

export default function Builder() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<PlanResponse | null>(null);
  const [draft, setDraft] = useState<Record<string, unknown> | null>(null);
  const [partId, setPartId] = useState<string | null>(null);
  const [stl, setStl] = useState<ArrayBuffer | null>(null);

  const apply = (r: PlanResponse) => {
    setRes(r);
    setDraft(r.spec ? { ...(r.spec as unknown as Record<string, unknown>) } : null);
    setPartId(r.plan?.printParts[0]?.id ?? null);
  };

  const build = useCallback(async (t: string) => {
    if (!t.trim()) return;
    setBusy(true);
    setError(null);
    try {
      apply(await post<PlanResponse>('/api/plan', { text: t }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, []);

  const update = async () => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      const r = await post<PlanResponse>('/api/plan', { spec: draft });
      apply({ ...r, notes: res?.notes, status: res?.status === 'closest' ? 'closest' : r.status, message: res?.message });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!res?.spec || !partId) {
      setStl(null);
      return;
    }
    let live = true;
    post<ArrayBuffer>('/api/stl', { spec: res.spec, part: partId })
      .then((b) => live && setStl(b))
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [res?.spec, partId]);

  // ?q= lets a shared link open straight to a result
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('q');
    if (q) {
      setText(q);
      build(q);
    }
  }, [build]);

  const download = async (id: string) => {
    if (!res?.spec) return;
    const buf = await post<ArrayBuffer>('/api/stl', { spec: res.spec, part: id });
    const url = URL.createObjectURL(new Blob([buf], { type: 'model/stl' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${res.spec.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${id}.stl`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const plan = res?.plan;
  const spec = res?.spec;

  return (
    <main>
      <header className="top">
        <div className="brand">3D Dream Builder</div>
        <div className="tag">Describe it. Print it. Build it.</div>
      </header>

      <section className="ask">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            build(text);
          }}
        >
          <label htmlFor="dream" className="sr">What do you want to make?</label>
          <textarea
            id="dream"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="What do you want to make? For example: a box for my Raspberry Pi 4 with two cable holes on the back"
            rows={3}
            maxLength={600}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) build(text);
            }}
          />
          <button type="submit" disabled={busy || !text.trim()}>{busy ? 'Building…' : 'Build it'}</button>
        </form>
        <div className="chips" aria-label="Examples">
          {EXAMPLE_PROMPTS.map((p) => (
            <button key={p} className="chip" type="button" onClick={() => { setText(p); build(p); }}>
              {p}
            </button>
          ))}
        </div>
        <p className="families">Works today for: boxes and enclosures · mounts and brackets · drawer organizers · speaker cabinets</p>
      </section>

      {error && <div className="notice bad" role="alert">{error}</div>}

      {res?.status === 'unsupported' && (
        <section className="notice">
          <p>{res.message}</p>
          <div className="chips">
            {res.suggestions?.map((p) => (
              <button key={p} className="chip" type="button" onClick={() => { setText(p); build(p); }}>{p}</button>
            ))}
          </div>
        </section>
      )}

      {plan && spec && (
        <>
          {res.status === 'closest' && <div className="notice">{res.message}</div>}
          <section className="result">
            <div className="left">
              <div className="card">
                <div className="cardhead">
                  <h1>{plan.title}</h1>
                  <span className="pill">{FAMILY_LABEL[plan.family]}</span>
                </div>
                <div className="tabs" role="tablist">
                  {plan.printParts.map((p) => (
                    <button key={p.id} role="tab" aria-selected={p.id === partId} className={p.id === partId ? 'tab on' : 'tab'} onClick={() => setPartId(p.id)}>
                      {p.name}
                    </button>
                  ))}
                </div>
                <Viewer stl={stl} label={`3D preview of ${plan.title}`} />
                <p className="hint">Drag to turn, pinch or scroll to zoom. The grid is a 220 mm print bed.</p>
              </div>

              <div className="card">
                <h2>Adjust</h2>
                <div className="fields">
                  {draft &&
                    FIELDS[spec.family]
                      .filter((f) => !f.when || f.when(draft as unknown as Spec))
                      .map((f) => (
                        <label key={f.key} className={f.kind === 'bool' ? 'field check' : 'field'}>
                          <span>{f.label}</span>
                          {f.kind === 'num' && (
                            <input type="number" inputMode="decimal" step="any" value={String(draft[f.key] ?? '')}
                              onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value === '' ? '' : Number(e.target.value) })} />
                          )}
                          {f.kind === 'bool' && (
                            <input type="checkbox" checked={!!draft[f.key]} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.checked })} />
                          )}
                          {f.kind === 'select' && (
                            <select value={String(draft[f.key])} onChange={(e) => setDraft({ ...draft, [f.key]: isNaN(Number(e.target.value)) ? e.target.value : Number(e.target.value) })}>
                              {f.options!.map((o) => <option key={o} value={o}>{o}</option>)}
                            </select>
                          )}
                        </label>
                      ))}
                </div>
                <button className="secondary" onClick={update} disabled={busy}>Update files</button>
              </div>
            </div>

            <div className="right">
              {(res.notes?.length || plan.warnings.length) ? (
                <div className="card notes">
                  {res.notes?.map((n) => <p key={n}>{n}</p>)}
                  {plan.warnings.map((n) => <p key={n} className="warn">{n}</p>)}
                </div>
              ) : null}

              <div className="card">
                <h2><span className="badge print">PRINT</span> Parts to print</h2>
                <ul className="list">
                  {plan.printParts.map((p) => (
                    <li key={p.id}>
                      <div className="row">
                        <strong>{p.qty > 1 ? `${p.qty} x ` : ''}{p.name}</strong>
                        <button className="dl" onClick={() => download(p.id)}>Download STL</button>
                      </div>
                      <div className="muted">{p.sizeMm.join(' x ')} mm · {p.printNote}</div>
                    </li>
                  ))}
                </ul>
                <div className="muted small">
                  {plan.printSettings.material} · {plan.printSettings.layerHeight} layers · {plan.printSettings.infill} infill · supports: {plan.printSettings.supports}
                </div>
              </div>

              <div className="card">
                <h2><span className="badge buy">BUY</span> Hardware to buy</h2>
                <ul className="list">
                  {plan.buyItems.map((b) => (
                    <li key={b.name}>
                      <div className="row">
                        <strong>{b.qty} x {b.name}</strong>
                        {b.optional && <span className="opt">optional</span>}
                      </div>
                      <div className="muted">{b.why}</div>
                      <div className="links">
                        {b.links.map((l) => (
                          <a key={l.store} href={l.url} target="_blank" rel="noopener noreferrer">Search {l.store}</a>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="card">
                <h2>Build steps</h2>
                <ol className="steps">{plan.steps.map((s) => <li key={s}>{s}</li>)}</ol>
              </div>

              <div className="card facts">
                {Object.entries(plan.facts).map(([k, v]) => (
                  <div key={k}><span>{k.replace(/([A-Z])/g, ' $1').toLowerCase()}</span><b>{String(v)}</b></div>
                ))}
              </div>
            </div>
          </section>
        </>
      )}

      <footer className="foot">
        Files are generated from tested templates and checked to be watertight before you download them. Measure twice, print once.
        {res?.parser && <span> · Reader: {res.parser === 'bedrock' ? 'Amazon Bedrock' : 'built-in'}</span>}
      </footer>
    </main>
  );
}
