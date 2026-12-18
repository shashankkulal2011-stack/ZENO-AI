import { authed, deny } from '@/lib/auth';
import { promises as fs } from 'fs';
import path from 'path';
import { dataPath } from '@/lib/data-dir';

export async function GET(req: Request) {
  if (!authed(req)) return deny();
  const f = path.resolve(new URL(req.url).searchParams.get('file') || '');
  const root = path.resolve(dataPath('audio'));
  const rel = path.relative(root, f);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || !f.endsWith('.wav'))
    return Response.json({ error: 'Not allowed' }, { status: 400 });
  const buf = await fs.readFile(f).catch(() => null);
  if (!buf) return Response.json({ error: 'Not found' }, { status: 404 });
  return new Response(buf, { headers: { 'Content-Type': 'audio/wav' } });
}
