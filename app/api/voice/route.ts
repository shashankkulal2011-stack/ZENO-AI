import { authed, deny } from '@/lib/auth';
export const maxDuration = 60;
export async function POST(req: Request) {
  if (!authed(req)) return deny();
  const buf = Buffer.from(await req.arrayBuffer()); const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: 'GEMINI_API_KEY missing (voice typing uses Gemini).' }, { status: 400 });
  if (buf.length < 3000 || buf.length > 5_000_000) return Response.json({ error: 'Recording too short or too long.' }, { status: 400 });
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ parts: [{ text: 'Transcribe this audio exactly. It may be English, Hindi or Hinglish (write Hinglish in Roman letters). Reply with ONLY the transcript, or an empty reply if there is no speech.' }, { inline_data: { mime_type: 'audio/wav', data: buf.toString('base64') } }] }] }), signal: AbortSignal.timeout(50000) });
  if (!r.ok) return Response.json({ error: `Transcription failed (${r.status})` }, { status: 502 });
  const j = await r.json(); return Response.json({ text: (j.candidates?.[0]?.content?.parts?.map((x: any) => x.text).join('') ?? '').trim() });
}
