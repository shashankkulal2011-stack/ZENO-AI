import { authed, deny } from '@/lib/auth'; import { complete, PROVIDERS, Provider, model } from '@/lib/brain'; import { recordTest } from '@/lib/secrets';
export async function POST(req: Request) {
  if (!authed(req)) return deny(); const { provider } = await req.json(); if (!(PROVIDERS as readonly string[]).includes(provider)) return Response.json({ error: 'Unknown provider' }, { status: 400 });
  const t0 = Date.now();
  try { const r = await complete([{ role: 'user', content: 'Reply with the single word: ok' }], undefined, provider as Provider); recordTest(provider, { ok: !!r }); return Response.json({ ok: !!r, ms: Date.now() - t0, model: model(provider as Provider) }); }
  catch (e: any) { recordTest(provider, { ok: false, error: e.message.slice(0, 200) }); return Response.json({ ok: false, error: e.message.slice(0, 300) }); }
}
