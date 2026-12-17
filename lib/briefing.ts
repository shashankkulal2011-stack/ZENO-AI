// Scheduled daily briefing (heartbeat comes from the Electron app). Set BRIEFING_HOUR=8 in .env.local to enable (India time).
import { promises as fs } from 'fs'; import { runAgent } from './agent';
const F = '.data/briefing.json'; let running = false;
export const loadBriefing = async () => { try { return JSON.parse(await fs.readFile(F, 'utf8')); } catch { return null; } };
const day = (d: number) => new Date(d + 330 * 60000).toISOString().slice(0, 10);
export async function makeBriefing() {
  if (running) throw new Error('A briefing is already being prepared.'); running = true;
  try {
    const steps = await runAgent([{ role: 'user', content: 'Prepare my briefing for today. Use get_time, list_tasks, calendar_events (today), and if connected youtube_channel, youtube_analytics and youtube_trending. If a tool fails or is not connected, skip that part and say it is unavailable. Be short and friendly: max 10 lines, ending with my top 3 priorities. Never invent data.' }], { maxSteps: 9 });
    const text = steps.find(s => s.type === 'final')?.text || ''; const rec = { at: new Date().toISOString(), ok: !!text && !steps.some(s => s.type === 'approval'), text };
    await fs.mkdir('.data', { recursive: true }); await fs.writeFile(F, JSON.stringify(rec, null, 1)); return rec;
  } finally { running = false; }
}
export async function briefingTick() {
  const h = process.env.BRIEFING_HOUR; if (h === undefined || h === '' || running) return false;
  if (new Date(Date.now() + 330 * 60000).getUTCHours() < Number(h)) return false;
  const last = await loadBriefing(); if (last && day(new Date(last.at).getTime()) === day(Date.now())) return false;
  void makeBriefing().catch(() => {}); return true;
}
