import { authed, deny } from '@/lib/auth'; import { loadBriefing, makeBriefing } from '@/lib/briefing';
export const maxDuration = 300;
export async function GET(req: Request) { return authed(req) ? Response.json((await loadBriefing()) ?? {}) : deny(); }
export async function POST(req: Request) { if (!authed(req)) return deny(); try { return Response.json(await makeBriefing()); } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); } }
