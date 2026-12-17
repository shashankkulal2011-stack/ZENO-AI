import { authed, deny } from '@/lib/auth'; import { VOICES, installed, installedVoices, installPiper, installVoice } from '@/lib/piper';
import * as kokoro from '@/lib/kokoro';
export const maxDuration = 180;
export async function GET(req: Request) { if (!authed(req)) return deny(); return Response.json({ piperInstalled: await installed(), downloaded: await installedVoices(), available: Object.keys(VOICES), kokoroInstalled: await kokoro.installed(), kokoroVoices: kokoro.VOICES }); }
export async function POST(req: Request) {
  if (!authed(req)) return deny(); const { action, voice } = await req.json();
  try { if (action === 'install_piper') return Response.json({ message: await installPiper() }); if (action === 'install_voice') return Response.json({ message: await installVoice(String(voice)) }); return Response.json({ error: 'Unknown action' }, { status: 400 }); }
  catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); }
}
