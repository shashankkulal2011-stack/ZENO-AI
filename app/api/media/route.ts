import { authed, deny } from '@/lib/auth'; import { promises as fs } from 'fs'; import path from 'path'; import { dataPath } from '@/lib/data-dir';
export async function GET(req: Request) {
  if (!authed(req)) return deny(); const f = path.resolve(new URL(req.url).searchParams.get('file') || ''), root = path.resolve(dataPath());
  if (!['videos', 'thumbnails', 'uploads', 'generated', 'screens', 'assets'].some(d => f.startsWith(path.join(root, d) + path.sep)) || !/\.(mp4|webm|jpg|jpeg|png|webp)$/i.test(f)) return Response.json({ error: 'Not allowed' }, { status: 400 });
  const s = await fs.stat(f).catch(() => null); if (!s || s.size > 300 * 1048576) return Response.json({ error: 'Not found or too large' }, { status: 404 });
  const mime = f.endsWith('.webm') ? 'video/webm' : f.endsWith('.mp4') ? 'video/mp4' : f.endsWith('.png') ? 'image/png' : f.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
  return new Response(await fs.readFile(f), { headers: { 'Content-Type': mime } });
}
