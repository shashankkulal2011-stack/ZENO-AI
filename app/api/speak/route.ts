// Spoken chat replies with a real, analyzable voice (Piper or Kokoro, both free/local) when available; otherwise the client falls back to the browser's own voice.
import { authed, deny } from '@/lib/auth'; import { promises as fs } from 'fs'; import * as piper from '@/lib/piper'; import * as kokoro from '@/lib/kokoro';
const env = (k: string) => process.env[k] || '';
export const maxDuration = 60;
export async function POST(req: Request) {
  if (!authed(req)) return deny(); const { text } = await req.json(); const t = String(text || '').slice(0, 1500); if (!t) return Response.json({ error: 'No text' }, { status: 400 });
  const pref = env('PREFERRED_TTS') || 'piper';
  const tryPiper = async () => { if (!(await piper.installed())) throw 0; const vs = await piper.installedVoices(); if (!vs.length) throw 0; const name = Object.entries(piper.VOICES).find(([, id]) => id === vs[0])?.[0] || Object.keys(piper.VOICES)[0]; return piper.speak(t, name); };
  const tryKokoro = () => kokoro.speak(t);
  try {
    const file = pref === 'kokoro' ? await tryKokoro().catch(() => tryPiper()) : await tryPiper().catch(() => tryKokoro());
    return new Response(await fs.readFile(file), { headers: { 'Content-Type': 'audio/wav' } });
  } catch { return Response.json({ useBrowser: true }, { status: 200 }); }
}
