import { timingSafeEqual } from 'crypto';
export function authed(req: Request) {
  const want = process.env.ZENO_ACCESS_TOKEN || ''; const got = (req.headers.get('authorization') || '').replace('Bearer ', '');
  if (want.length < 16 || got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}
export const deny = () => Response.json({ error: 'Unauthorized' }, { status: 401 });
