import { authed, deny } from '@/lib/auth'; import { agentList, setAgentEnabled } from '@/lib/orchestrator';
export async function GET(req: Request) { return authed(req) ? Response.json(await agentList()) : deny(); }
export async function POST(req: Request) { if (!authed(req)) return deny(); const { id, enabled } = await req.json(); try { await setAgentEnabled(String(id), !!enabled); return Response.json(await agentList()); } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); } }
