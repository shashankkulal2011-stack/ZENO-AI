import { authed, deny } from '@/lib/auth'; import { listMyFiles, readMyFile } from '@/lib/filesystem';
export async function GET(req: Request) { if (!authed(req)) return deny(); const q = new URL(req.url).searchParams, f = q.get('folder') || '', s = q.get('sub') || '';
  try { return Response.json(q.get('read') ? { text: await readMyFile(f, s) } : { items: await listMyFiles(f, s) }); } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); } }
