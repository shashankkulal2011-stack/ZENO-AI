import { authed, deny } from '@/lib/auth';
import { promises as fs } from 'fs';
import path from 'path';
import crypto from 'crypto';
import { describeImage } from '@/lib/images';
import { dataPath } from '@/lib/data-dir';

const TEXT = ['.txt', '.md', '.csv', '.json', '.log'];
const IMG: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp'
};
export const maxDuration = 60;

export async function POST(req: Request) {
  if (!authed(req)) return deny();
  const form = await req.formData().catch(() => null);
  const f = form?.get('file');
  if (!(f instanceof File))
    return Response.json({ error: 'No file received.' }, { status: 400 });

  const ext = path.extname(f.name).toLowerCase();
  const isImg = ext in IMG;
  const isText = TEXT.includes(ext);
  if (!isImg && !isText)
    return Response.json({ error: `"${ext || 'that type'}" is not supported yet. Try an image (png/jpg/webp) or a text file (txt/md/csv/json). PDFs and Word files are not supported yet.` }, { status: 400 });
  if (f.size > (isImg ? 8 : 2) * 1048576)
    return Response.json({ error: `Too large (max ${isImg ? 8 : 2} MB for this type).` }, { status: 400 });

  const buf = Buffer.from(await f.arrayBuffer());
  const id = crypto.randomUUID().slice(0, 10);
  const dir = dataPath('uploads');
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, id + ext);
  await fs.writeFile(file, buf);

  let context = '';
  if (isText) context = `[Attached file: ${f.name}]\n${buf.toString('utf8').slice(0, 6000)}`;
  else context = `[Attached image: ${f.name}] Description: ${await describeImage(file)}`;

  return Response.json({ id, name: f.name, kind: isImg ? 'image' : 'text', file, context });
}
