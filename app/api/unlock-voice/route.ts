// Unauthenticated on purpose: this is how you unlock before you have a token. Rate-limited; compares a normalized phrase, never logs it.
const hits: number[] = [];
const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();
export async function POST(req: Request) {
  if (process.env.ZENO_VOICE_UNLOCK !== '1') return Response.json({ error: 'Voice unlock is turned off. Enable it in Settings once you are signed in.' }, { status: 403 });
  const now = Date.now(); while (hits.length && now - hits[0] > 600000) hits.shift(); if (hits.length >= 8) return Response.json({ error: 'Too many attempts. Try again later or type your password.' }, { status: 429 });
  hits.push(now);
  const key = process.env.GEMINI_API_KEY; if (!key) return Response.json({ error: 'Voice unlock needs a Gemini key set up first.' }, { status: 400 });
  const buf = Buffer.from(await req.arrayBuffer()); if (buf.length < 3000 || buf.length > 3_000_000) return Response.json({ error: 'Recording too short or too long.' }, { status: 400 });
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ parts: [{ text: 'Transcribe this short audio exactly. Reply with ONLY the words spoken, nothing else.' }, { inline_data: { mime_type: 'audio/wav', data: buf.toString('base64') } }] }] }), signal: AbortSignal.timeout(20000) }).catch(() => null);
  if (!r?.ok) return Response.json({ error: 'Could not transcribe.' }, { status: 502 });
  const j = await r.json(); const said = norm((j.candidates?.[0]?.content?.parts?.map((x: any) => x.text).join('') ?? ''));
  const want = norm(process.env.ZENO_ACCESS_TOKEN || ''); if (!want || said !== want) return Response.json({ ok: false });
  return Response.json({ ok: true, token: process.env.ZENO_ACCESS_TOKEN });
}
