import { authed, deny } from '@/lib/auth'; import { promises as fs } from 'fs';
export async function POST(req: Request) { if (!authed(req)) return deny(); const { on } = await req.json(); if (on) await fs.writeFile('.data/remember-me', '1'); else await fs.rm('.data/remember-me', { force: true }); return Response.json({ ok: true }); }
