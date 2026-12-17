import { authed, deny } from '@/lib/auth'; import { ytMonetization } from '@/lib/google';
export async function GET(req: Request) { if (!authed(req)) return deny(); try { return Response.json(await ytMonetization()); } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); } }
