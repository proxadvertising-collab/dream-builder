import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
export function GET() {
  return NextResponse.json({ ok: true, parser: process.env.INTENT_PARSER === 'bedrock' ? 'bedrock' : 'local' });
}
