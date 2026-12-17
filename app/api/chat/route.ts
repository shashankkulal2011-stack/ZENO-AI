import { authed, deny } from '@/lib/auth'; import { orchestrate } from '@/lib/orchestrator'; import { appendHistory } from '@/lib/history';
export const maxDuration = 300;
export async function POST(req: Request) {
  if (!authed(req)) return deny();
  const { messages } = await req.json();
  if (!Array.isArray(messages) || !messages.length || messages.length > 40) return Response.json({ error: 'Bad input' }, { status: 400 });
  const clean = messages.map((m: any) => ({ role: (m.role === 'assistant' ? 'assistant' : 'user') as 'assistant' | 'user', content: String(m.content).slice(0, 4000) }));
  const { steps, agent } = await orchestrate(clean, req.signal);
  const fin = steps.find(s => s.type === 'final')?.text; const last = clean[clean.length - 1];
  if (last.role === 'user' && fin) await appendHistory({ role: 'user', content: last.content }, { role: 'assistant', content: fin });
  return Response.json({ steps, agent, mode: process.env.ZENO_MODE || 'balance' });
}
