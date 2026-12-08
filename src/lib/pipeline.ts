import { generate, type GenerationResult } from './generators';
import { normalizeSpec } from './normalize';
import { getParser } from './parser';
import { buildPlan, type Plan } from './plan';
import type { Spec } from './spec';

export interface PlanResponse {
  status: 'ok' | 'closest' | 'unsupported';
  parser: 'local' | 'bedrock';
  message?: string;
  suggestions?: string[];
  spec?: Spec;
  notes?: string[];
  plan?: Plan;
}

// Small in-memory cache so the plan call and the STL downloads that follow it
// don't rebuild the same geometry.
const cache = new Map<string, Promise<GenerationResult>>();
export function generateCached(spec: Spec): Promise<GenerationResult> {
  const key = JSON.stringify(spec);
  let hit = cache.get(key);
  if (!hit) {
    hit = generate(spec);
    cache.set(key, hit);
    hit.catch(() => cache.delete(key));
    if (cache.size > 30) cache.delete(cache.keys().next().value as string);
  }
  return hit;
}

export async function planFromSpec(input: Spec, notes: string[] = [], parser: 'local' | 'bedrock' = 'local'): Promise<PlanResponse> {
  const { spec, warnings } = normalizeSpec(input);
  const gen = await generateCached(spec);
  const plan = buildPlan(spec, gen, notes);
  plan.warnings = [...warnings, ...plan.warnings];
  return { status: 'ok', parser, spec, notes, plan };
}

export async function planFromText(text: string): Promise<PlanResponse> {
  const parser = getParser();
  const r = await parser.parse(text);
  if (r.status === 'unsupported') return { status: 'unsupported', parser: parser.name, message: r.message, suggestions: r.suggestions };
  const res = await planFromSpec(r.spec, r.notes, parser.name);
  if (r.status === 'closest') return { ...res, status: 'closest', message: r.message };
  return res;
}
