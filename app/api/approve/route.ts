import { authed, deny } from '@/lib/auth'; import { runApproved } from '@/lib/agent';
export const maxDuration = 120;
export async function POST(req: Request) {
  if (!authed(req)) return deny(); const { tool, args } = await req.json();
  try { return Response.json({ result: await runApproved(String(tool), args) }); } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); }
}
