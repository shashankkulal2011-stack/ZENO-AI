import { authed, deny } from '@/lib/auth'; import { generateImage } from '@/lib/images';
export const maxDuration = 120;
export async function POST(req: Request) { if (!authed(req)) return deny(); const { prompt, vertical } = await req.json(); try { return Response.json(await generateImage(String(prompt), !!vertical)); } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); } }
