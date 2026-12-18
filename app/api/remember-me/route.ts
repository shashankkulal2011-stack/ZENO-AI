import { authed, deny } from '@/lib/auth';
import { promises as fs } from 'fs';
import { dataPath, DATA_DIR } from '@/lib/data-dir';

export async function POST(req: Request) {
  if (!authed(req)) return deny();
  const { on } = await req.json();
  await fs.mkdir(DATA_DIR, { recursive: true });
  if (on) await fs.writeFile(dataPath('remember-me'), '1');
  else await fs.rm(dataPath('remember-me'), { force: true });
  return Response.json({ ok: true });
}
