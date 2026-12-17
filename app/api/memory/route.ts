import { authed, deny } from '@/lib/auth'; import { listMem, delMem } from '@/lib/memory';
export async function GET(req: Request) { return authed(req) ? Response.json(await listMem()) : deny(); }
export async function DELETE(req: Request) { if (!authed(req)) return deny(); await delMem(new URL(req.url).searchParams.get('id') || undefined); return Response.json({ ok: true }); }
