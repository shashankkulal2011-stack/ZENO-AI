import { authed, deny } from '@/lib/auth'; import { addCustomRepo, removeCustomRepo } from '@/lib/repos';
export const maxDuration = 30;
export async function POST(req: Request) { if (!authed(req)) return deny(); const { repo } = await req.json(); try { return Response.json(await addCustomRepo(String(repo))); } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); } }
export async function DELETE(req: Request) { if (!authed(req)) return deny(); const { repo } = await req.json(); return Response.json(await removeCustomRepo(String(repo))); }
