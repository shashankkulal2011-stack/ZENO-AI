import { authed, deny } from '@/lib/auth'; import { repoList, setRepoEnabled } from '@/lib/repos';
export const maxDuration = 60;
export async function GET(req: Request) { return authed(req) ? Response.json(await repoList()) : deny(); }
export async function POST(req: Request) { if (!authed(req)) return deny(); const { id, enabled } = await req.json(); try { await setRepoEnabled(String(id), !!enabled); return Response.json({ ok: true }); } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); } }
