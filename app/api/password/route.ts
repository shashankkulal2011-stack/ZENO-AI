import { authed, deny } from '@/lib/auth';
import { promises as fs } from 'fs';
import crypto from 'crypto';
import { dataPath, DATA_DIR } from '@/lib/data-dir';

export async function POST(req: Request) {
  if (!authed(req)) return deny();

  try {
    const { newPassword } = await req.json();
    const np = String(newPassword || '');

    if (np.length < 16) {
      return Response.json({ error: 'Use at least 16 characters.' }, { status: 400 });
    }

    const SF = dataPath('secrets.enc');
    const oldKey = process.env.ZENO_ACCESS_TOKEN || '';
    let obj: Record<string, string> = {};

    try {
      const b = await fs.readFile(SF);
      if (b.length < 29) throw new Error('Invalid encrypted settings file.');
      const d = crypto.createDecipheriv('aes-256-gcm', crypto.scryptSync(oldKey, 'zeno-v1', 32), b.subarray(0, 12));
      d.setAuthTag(b.subarray(12, 28));
      obj = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('Invalid settings data.');
    } catch (e: any) {
      if (e.code !== 'ENOENT') throw new Error('Saved settings could not be decrypted. Password was not changed.');
    }

    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', crypto.scryptSync(np, 'zeno-v1', 32), iv);
    const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);

    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(SF, Buffer.concat([iv, c.getAuthTag(), ct]));
    await fs.writeFile(dataPath('access-token'), np, { mode: 0o600 });

    return Response.json({ ok: true, message: 'Password changed. Close ZENO completely and reopen it.' });
  } catch (e: any) {
    return Response.json({ error: e.message || 'Password change failed.' }, { status: 500 });
  }
}
