import { authed, deny } from '@/lib/auth'; import { authUrl, disconnect } from '@/lib/google';
export async function GET(req: Request) { if (!authed(req)) return deny(); try { return Response.json({ url: authUrl() }); } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); } }
export async function DELETE(req: Request) { if (!authed(req)) return deny(); await disconnect(); return Response.json({ ok: true }); }
