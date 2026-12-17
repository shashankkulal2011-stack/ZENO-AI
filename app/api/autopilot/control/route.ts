import { authed, deny } from '@/lib/auth'; import { saveCfg, start, stopJob } from '@/lib/autopilot';
export async function POST(req: Request) {
  if (!authed(req)) return deny(); const b = await req.json(); const action = b.action;
  if (action === 'config') { const c = b.cfg || {}; return Response.json({ cfg: await saveCfg({ niche: c.niche, language: c.language, shortsPerDay: c.shortsPerDay, longPerDay: c.longPerDay, hour: c.hour, mode: c.mode }) }); }
  if (action === 'start') { await saveCfg({ enabled: true, paused: false }); return Response.json({ message: await start() }); }
  if (action === 'pause') { await saveCfg({ paused: true }); return Response.json({ message: 'Paused. A video already in progress will finish; no new ones start.' }); }
  if (action === 'resume') { await saveCfg({ paused: false }); return Response.json({ message: 'Resumed.' }); }
  if (action === 'stop') { const was = stopJob(); await saveCfg({ enabled: false }); return Response.json({ message: was ? 'Stopping. The current step will end shortly.' : 'Autopilot is off.' }); }
  return Response.json({ error: 'Unknown action' }, { status: 400 });
}
