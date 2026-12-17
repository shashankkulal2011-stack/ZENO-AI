// Central task manager: every agent run is tracked (agent, task, progress, time, errors, resource use).
import { promises as fs } from 'fs';
export type Run = { id: string; agent: string; task: string; status: 'running' | 'done' | 'failed' | 'cancelled'; steps: number; max: number; progress: number; startedAt: number; endedAt?: number; ms?: number; cpuMs?: number; rssMB?: number; error?: string };
const F = '.data/runs.json'; const live = new Map<string, Run & { cpu0: NodeJS.CpuUsage }>();
export const loadRuns = async (): Promise<Run[]> => { try { return JSON.parse(await fs.readFile(F, 'utf8')); } catch { return []; } };
export function startRun(agent: string, task: string, max: number) { const r = { id: crypto.randomUUID().slice(0, 8), agent, task: task.slice(0, 160), status: 'running' as const, steps: 0, max, progress: 0, startedAt: Date.now(), cpu0: process.cpuUsage() }; live.set(r.id, r); return r; }
export function bumpRun(id: string, s?: { type?: string; tool?: string; text?: string }) { const r: any = live.get(id); if (r) { if (s) r.last = ((s.type === 'tool' ? (s.tool || 'tool') : s.type) + ': ' + String(s.text || '')).slice(0, 140); r.steps++; r.progress = Math.min(95, Math.round(r.steps / r.max * 100)); } }
export async function endRun(id: string, status: Run['status'], error?: string) {
  const r = live.get(id); if (!r) return; live.delete(id); const c = process.cpuUsage(r.cpu0); const { cpu0, ...rest } = r;
  const done: Run = { ...rest, status, error: error?.slice(0, 240), progress: status === 'done' ? 100 : r.progress, endedAt: Date.now(), ms: Date.now() - r.startedAt, cpuMs: Math.round((c.user + c.system) / 1000), rssMB: Math.round(process.memoryUsage().rss / 1048576) };
  await fs.mkdir('.data', { recursive: true }); await fs.writeFile(F, JSON.stringify([...await loadRuns(), done].slice(-100)));
}
export const liveRuns = () => [...live.values()].map(({ cpu0, ...r }) => ({ ...r, ms: Date.now() - r.startedAt }));
