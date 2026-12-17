import { authed, deny } from '@/lib/auth'; import { transcribe, findWhisper } from '@/lib/wake'; const { parse } = require('../../../lib/voicecmd');
export const maxDuration = 30;
export async function GET(req: Request) { return authed(req) ? Response.json({ engine: findWhisper() ? 'whisper.cpp' : 'none' }) : deny(); }
export async function POST(req: Request) {
  if (!authed(req)) return deny(); const buf = Buffer.from(await req.arrayBuffer()); if (buf.length < 2000 || buf.length > 600000) return Response.json({ error: 'bad audio size' }, { status: 400 });
  try { const text = await transcribe(buf); return Response.json({ text, ...(parse(text) || {}) }); } catch (e: any) { return Response.json({ engine: e.message === 'NO_ENGINE' ? 'none' : 'error', error: e.message }, { status: e.message === 'NO_ENGINE' ? 200 : 500 }); }
}
