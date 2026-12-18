// Autopilot: makes + uploads videos by itself within limits the user sets. Guardrails live HERE (protected from self-editing).
import { promises as fs } from 'fs'; import { dataPath, DATA_DIR } from './data-dir'; import { runAgent, Step } from './agent'; import { startRun, bumpRun, endRun } from './runs';
export type Cfg = { enabled: boolean; paused: boolean; shortsPerDay: number; longPerDay: number; niche: string; language: string; mode: 'private' | 'schedule' | 'public'; hour: number };
export type Entry = { at: string; ok: boolean; kind?: 'short' | 'long'; title?: string; url?: string; note: string };
const CF = dataPath('autopilot.json'), LG = dataPath('autopilot-log.json');
const DEF: Cfg = { enabled: false, paused: false, shortsPerDay: 1, longPerDay: 1, niche: '', language: 'English', mode: 'private', hour: 10 };
let running = false, ctl: AbortController | null = null, live: Step[] = [], curKind = '';
export const isRunning = () => running; export const getLive = () => ({ running, kind: curKind, steps: live.slice(-25) });
export const loadCfg = async (): Promise<Cfg> => { try { return { ...DEF, ...JSON.parse(await fs.readFile(CF, 'utf8')) }; } catch { return DEF; } };
export const loadLog = async (): Promise<Entry[]> => { try { return JSON.parse(await fs.readFile(LG, 'utf8')); } catch { return []; } };
const clamp = (v: any, lo: number, hi: number) => Math.min(Math.max(Math.floor(+v) || 0, lo), hi);
export async function saveCfg(p: any) {
  const c = await loadCfg();
  if (typeof p.enabled === 'boolean') c.enabled = p.enabled; if (typeof p.paused === 'boolean') c.paused = p.paused;
  if (p.shortsPerDay !== undefined) c.shortsPerDay = clamp(p.shortsPerDay, 0, 3); if (p.longPerDay !== undefined) c.longPerDay = clamp(p.longPerDay, 0, 2);
  if (typeof p.niche === 'string') c.niche = p.niche.slice(0, 120); if (typeof p.language === 'string') c.language = p.language.slice(0, 30);
  if (['private', 'schedule', 'public'].includes(p.mode)) c.mode = p.mode; if (p.hour !== undefined && +p.hour >= 0 && +p.hour <= 23) c.hour = Math.floor(+p.hour);
  await fs.mkdir(DATA_DIR, { recursive: true }); await fs.writeFile(CF, JSON.stringify(c, null, 1)); return c;
}
const ist = () => new Date(Date.now() + 330 * 60000); const day = (t: number) => new Date(t + 330 * 60000).toISOString().slice(0, 10);
export async function todayCounts() { const d = day(Date.now()), t = (await loadLog()).filter(e => e.ok && day(new Date(e.at).getTime()) === d); return { short: t.filter(e => e.kind === 'short').length, long: t.filter(e => e.kind === 'long').length }; }
export async function tick() {
  const c = await loadCfg(); if (!c.enabled) return { started: false, reason: 'autopilot is off' }; if (c.paused) return { started: false, reason: 'paused' }; if (running) return { started: false, reason: 'busy' };
  const n = await todayCounts(), kind = n.short < c.shortsPerDay ? 'short' : n.long < c.longPerDay ? 'long' : null; if (!kind) return { started: false, reason: 'daily targets reached' };
  if (ist().getUTCHours() < c.hour) return { started: false, reason: 'not time yet' };
  const last = (await loadLog()).slice(-1)[0]; if (last && !last.ok && Date.now() - new Date(last.at).getTime() < 3600e3) return { started: false, reason: 'waiting after a failure' };
  void runJob(kind).catch(() => {}); return { started: true, kind };
}
export async function start() { if (running) return 'Autopilot is already working on a video.'; const c = await loadCfg(), n = await todayCounts(); const kind = n.short < c.shortsPerDay ? 'short' : n.long < c.longPerDay ? 'long' : 'short'; void runJob(kind).catch(() => {}); return `Started one ${kind} video. It takes several minutes. Watch the Activity panel.`; }
export const stopJob = () => { ctl?.abort(); return running; };
export async function runJob(kind: 'short' | 'long'): Promise<Entry> {
  if (running) throw new Error('Already running'); running = true; ctl = new AbortController(); live = []; curKind = kind;
  const c = await loadCfg(); let log = await loadLog(); let entry: Entry; const run = startRun('video', `Autopilot ${kind} video`, 18); const long = kind === 'long';
  const made = log.filter(e => e.title).slice(-15).map(e => e.title).join(' | ') || 'none';
  const goal = `AUTOPILOT JOB (nobody is watching). Goal: grow the user's YouTube channel toward Partner Program eligibility with ORIGINAL, genuinely useful videos.
Niche: ${c.niche || '(infer it from my recent videos)'}. Language: ${c.language}. Format: ${long ? 'LONG video (landscape, script 500-650 words)' : 'SHORT (vertical, script 90-130 words)'}.
Already made recently (do NOT repeat): ${made}.
In order: 1) check_tools (stop and report if something is missing). 2) youtube_channel + youtube_analytics + recall, to see what works. 3) youtube_trending or youtube_search to pick ONE topic backed by real data that fits the niche. 4) Write an ORIGINAL script with a strong hook, real value and a clear ending. Every fact, number and claim must be correct: double-check them, and leave out anything you are not sure about. No copying, nothing misleading. 5) find_media (${long ? 8 : 5} items; add video clips when the topic suits) then make_video (vertical: ${!long}), then quality_check (fix or stop if it fails). 6) youtube_upload with a clear title under 70 characters, a helpful description that includes the credits text returned by make_video, says the narration is AI-generated, and adds 3 hashtags, plus 10 relevant tags. 7) remember ONE short lesson about this topic/format. Finish with the title and link. If a step fails twice, stop and report honestly.`;
  const auto = (tool: string, a: any) => {
    if (tool !== 'youtube_upload') return null; const b = { ...a };
    if (c.mode === 'private') { b.privacy = 'private'; delete b.publishAt; }
    else if (c.mode === 'schedule') { b.privacy = 'private'; b.publishAt = new Date(Date.now() + 24 * 3600e3).toISOString().replace(/\.\d+Z$/, 'Z'); }
    else { b.privacy = 'public'; delete b.publishAt; } return b;
  };
  try {
    const steps = await runAgent([{ role: 'user', content: goal }], { maxSteps: 18, approveAuto: auto, signal: ctl.signal, onStep: s => { bumpRun(run.id); live.push(s); if (live.length > 60) live.shift(); } });
    const up = steps.find(s => s.type === 'result' && /Uploaded: https:\/\/youtu\.be\//.test(s.text)), tool = [...steps].reverse().find(s => s.type === 'tool' && s.text.startsWith('youtube_upload'));
    const title = tool?.text.match(/"title":"((?:[^"\\]|\\.)*)"/)?.[1], err = [...steps].reverse().find(s => s.type === 'error');
    await fs.mkdir(DATA_DIR, { recursive: true }); await fs.writeFile(dataPath('autopilot-last.json'), JSON.stringify(steps.map(s => ({ t: s.type, x: s.text.slice(0, 300) })), null, 1));
    const appr = steps.find(s => s.type === 'approval'), fin = steps.find(s => s.type === 'final')?.text, lastTool = [...steps].reverse().find(s => s.type === 'tool')?.text.split(' ')[0];
    const why = err ? err.text : appr ? `Needs approval for ${appr.tool}, which autopilot may not do` : fin ? `Stopped: ${fin}` : `Ran out of steps after ${lastTool || 'the start'}`;
    entry = up ? { at: new Date().toISOString(), ok: true, kind, title, url: up.text.match(/https:\/\/youtu\.be\/[\w-]+/)?.[0], note: `${c.mode} · ${kind}` } : { at: new Date().toISOString(), ok: false, kind, note: why.slice(0, 240) };
  } catch (e: any) { entry = { at: new Date().toISOString(), ok: false, kind, note: String(e.message).slice(0, 200) }; }
  finally { running = false; ctl = null; }
  await endRun(run.id, entry.ok ? 'done' : 'failed', entry.ok ? undefined : entry.note);
  log = [...(await loadLog()), entry].slice(-60);
  if (log.slice(-3).length === 3 && log.slice(-3).every(e => !e.ok)) { await saveCfg({ enabled: false }); log.push({ at: new Date().toISOString(), ok: false, note: 'Autopilot paused after 3 failures in a row.' }); }
  await fs.mkdir(DATA_DIR, { recursive: true }); await fs.writeFile(LG, JSON.stringify(log, null, 1)); return entry;
}
