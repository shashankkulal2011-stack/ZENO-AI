import { authed, deny } from '@/lib/auth'; import { promises as fs } from 'fs'; import crypto from 'crypto';
export async function POST(req: Request) {
  if (!authed(req)) return deny(); const { newPassword } = await req.json(); const np = String(newPassword || '');
  if (np.length < 16) return Response.json({ error: 'Use at least 16 characters.' }, { status: 400 });
  const SF = '.data/secrets.enc'; const oldKey = process.env.ZENO_ACCESS_TOKEN || '';
  let obj = {}; try { const b = await fs.readFile(SF); const d = crypto.createDecipheriv('aes-256-gcm', crypto.scryptSync(oldKey, 'zeno-v1', 32), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); obj = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')); } catch {}
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', crypto.scryptSync(np, 'zeno-v1', 32), iv), ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  await fs.writeFile(SF, Buffer.concat([iv, c.getAuthTag(), ct]));
  let env = await fs.readFile('.env.local', 'utf8').catch(() => '');
  env = /^ZENO_ACCESS_TOKEN=/m.test(env) ? env.replace(/^ZENO_ACCESS_TOKEN=.*$/m, `ZENO_ACCESS_TOKEN=${np}`) : env + `\nZENO_ACCESS_TOKEN=${np}\n`;
  await fs.writeFile('.env.local', env);
  return Response.json({ ok: true, message: 'Password changed. Close Zeno completely and open it again for the new password to take effect.' });
}
