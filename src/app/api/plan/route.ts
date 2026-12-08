import { NextResponse } from 'next/server';
import { planFromSpec, planFromText } from '@/lib/pipeline';
import type { Spec } from '@/lib/spec';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FAMILIES = ['enclosure', 'bracket', 'organizer', 'speaker'];

export async function POST(req: Request) {
  let body: { text?: unknown; spec?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Send JSON with "text" or "spec".' }, { status: 400 });
  }
  try {
    if (body.spec && typeof body.spec === 'object' && FAMILIES.includes((body.spec as Spec).family)) {
      return NextResponse.json(await planFromSpec(body.spec as Spec));
    }
    if (typeof body.text === 'string' && body.text.trim()) {
      return NextResponse.json(await planFromText(body.text.slice(0, 600)));
    }
    return NextResponse.json({ error: 'Describe what you want to make.' }, { status: 400 });
  } catch (err) {
    console.error('[plan]', err);
    return NextResponse.json({ error: 'Something went wrong building that. Try different sizes or wording.' }, { status: 500 });
  }
}
