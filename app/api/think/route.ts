import { authed, deny } from '@/lib/auth'; import { think, MODE_CFG, asMode } from '@/lib/pipeline';
export const maxDuration = 300;
export async function GET(req: Request) { return authed(req) ? Response.json({ modes: MODE_CFG }) : deny(); }
export async function POST(req: Request) {
  if (!authed(req)) return deny(); const { messages, mode, noCache, json } = await req.json();
  if (!Array.isArray(messages) || !messages.length || messages.length > 30) return Response.json({ error: 'Bad input' }, { status: 400 });
  const clean = messages.map((m: any) => ({ role: (m.role === 'assistant' ? 'assistant' : 'user') as 'assistant' | 'user', content: String(m.content).slice(0, 12000) }));
  try { return Response.json(await think(clean, asMode(mode || process.env.ZENO_MODE), req.signal, undefined, { noCache: !!noCache, json: !!json })); }
  catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); }
}
