import { authed, deny } from '@/lib/auth'; import { ytSummary } from '@/lib/google';
export async function GET(req: Request) { if (!authed(req)) return deny(); try { return Response.json(await ytSummary()); } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); } }
