import { authed, deny } from '@/lib/auth'; import { loadCfg, loadLog, isRunning, tick, getLive, todayCounts } from '@/lib/autopilot'; import { briefingTick } from '@/lib/briefing';
export async function GET(req: Request) { if (!authed(req)) return deny(); return Response.json({ cfg: await loadCfg(), running: isRunning(), live: getLive(), today: await todayCounts(), log: (await loadLog()).slice(-12) }); }
export async function POST(req: Request) { if (!authed(req)) return deny(); const a = await tick(); return Response.json({ ...a, briefingStarted: await briefingTick() }); }
