import { authed, deny } from '@/lib/auth';
import * as C from '@/lib/comfy';
import path from 'path';
import { dataPath } from '@/lib/data-dir';

export const maxDuration = 300;

export async function GET(req: Request) {
  if (!authed(req)) return deny();
  return Response.json({
    ...(await C.status()),
    configured: C.configured(),
    templates: C.configured() ? await C.listTemplates() : []
  });
}

export async function POST(req: Request) {
  if (!authed(req)) return deny();
  const b = await req.json();
  try {
    if (b.action === 'save')
      return Response.json({ name: await C.saveTemplate(b.name, String(b.json)) });

    if (b.action === 'img2img') {
      const f = path.resolve(String(b.file));
      const root = path.resolve(dataPath('uploads'));
      const rel = path.relative(root, f);
      if (!rel || rel.startsWith('..') || path.isAbsolute(rel))
        throw new Error('Source image must be an uploaded file.');
      const r = await C.comfyTxt2Img(String(b.prompt), {
        imageFile: f, denoise: +b.denoise || 0.6, vertical: !!b.vertical
      });
      return Response.json(r);
    }
    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (e: any) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}
