import { authed, deny } from '@/lib/auth'; import * as N from '@/lib/notify';
export async function GET(req: Request) { if (!authed(req)) return deny(); const l = await N.list();
  // The list never exposes message text until you ask to read it: only app, sender and time.
  return Response.json({ ...l, items: l.items.map(({ text, ...r }) => r) }); }
export async function POST(req: Request) {
  if (!authed(req)) return deny(); const b = await req.json();
  try { if (b.action === 'add') return Response.json(await N.add(b.app, b.text, b.sender)); if (b.action === 'read') return Response.json({ note: await N.readIt() });
    const l = await N.patch(b); return Response.json({ ...l, items: l.items.map(({ text, ...r }) => r) }); } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); }
}
