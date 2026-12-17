import { authed, deny } from '@/lib/auth'; import { loadHistory, clearHistory } from '@/lib/history';
export async function GET(req: Request) { return authed(req) ? Response.json((await loadHistory()).slice(-60)) : deny(); }
export async function DELETE(req: Request) { if (!authed(req)) return deny(); await clearHistory(); return Response.json({ ok: true }); }
