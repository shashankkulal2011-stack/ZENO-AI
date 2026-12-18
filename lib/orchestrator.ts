// Central orchestrator: picks ONE specialist agent per request, gives it only the tools it needs (least privilege), tracks the run.
import { promises as fs } from 'fs'; import { dataPath, DATA_DIR } from './data-dir'; import { runAgent, tools } from './agent'; import { Msg, strongestConfigured, active, model, Provider } from './brain'; import { complete } from './brain'; import { startRun, bumpRun, endRun, loadRuns, liveRuns } from './runs';
type Def = { id: string; name: string; desc: string; tools: string[] | null; extra: string; rx: RegExp | null; max: number };
const YT = ['youtube_channel', 'youtube_analytics', 'youtube_trending', 'youtube_search'], MEM = ['recall', 'remember', 'get_time'];
export const AGENTS: Def[] = [
  { id: 'community', name: 'Community agent', desc: 'Reads comments, suggests replies, edits video titles/descriptions and the channel description (each change needs approval).', tools: ['youtube_comments', 'youtube_reply', 'youtube_update_video', 'youtube_update_description', 'youtube_channel', ...MEM], extra: 'You are the Community agent. Be polite and honest; never post a reply without the approval step.', rx: /comment|reply to|replies/i, max: 8 },
  { id: 'video', name: 'Video producer', desc: 'Researches, writes, finds licensed media, narrates, renders, checks and prepares uploads.', tools: ['check_tools', 'find_media', 'find_assets', 'narrate', 'make_video', 'make_thumbnail', 'trim_video', 'merge_videos', 'convert_video', 'quality_check', 'youtube_upload', 'youtube_set_thumbnail', 'download_video', 'install_tool', 'hardware_info', 'comfy_status', 'autopilot_run_now', 'autopilot_status', 'autopilot_set', 'browser_open', 'browser_search', 'browser_click', 'browser_type', 'browser_screenshot', 'open_app', 'play_media', 'generate_image', ...YT, 'monetization_progress', ...MEM],
    extra: 'You are the Video producer. For a new video do, in order: 1) pick a topic from real data and say why; 2) write an ORIGINAL script and double-check every fact; 3) find_media; 4) make_video (it narrates and burns captions); 5) make_thumbnail; 6) quality_check; 7) write title, description (include the credits text and say narration is AI-generated) and tags; 8) STOP and show the user the result. Upload only through youtube_upload, which asks the user for approval.', rx: /video|short|reel|thumbnail|upload|render|narrat|voice ?over|autopilot|trim|merge|banao|bana do|upload karo/i, max: 16 },
  { id: 'coder', name: 'Coder', desc: 'Reads and improves Zeno\'s own code (one approved edit at a time, with backup and undo) and studies GitHub repos.', tools: ['list_source', 'read_source', 'edit_code', 'rollback_edit', 'github_search', 'github_read', 'fetch_url', 'hardware_info', ...MEM], extra: 'You are the Coder. Read before you edit, make ONE small change, explain why.', rx: /\b(code|bug|fix|debug|source|repo|github|improve yourself|your own)\b/i, max: 10 },
  { id: 'planner', name: 'Planner', desc: 'Calendar, tasks, daily plans and briefings.', tools: ['list_tasks', 'add_task', 'done_task', 'calendar_events', 'calendar_create', 'calendar_update', 'calendar_delete', 'list_my_files', 'read_my_file', ...YT.slice(0, 3), ...MEM], extra: 'You are the Planner. Be concise and practical.', rx: /calendar|schedule|meeting|task|remind|briefing|plan my|tomorrow|agenda/i, max: 8 },
  { id: 'research', name: 'Research agent', desc: 'Trends, channel analytics, monetization progress, web and GitHub research.', tools: [...YT, 'monetization_progress', 'fetch_url', 'github_search', 'github_read', 'chess_stats', 'analyze_chess_position', ...MEM], extra: 'You are the Research agent. Use only real data from tools and say what is unknown.', rx: /research|trend|analy|channel|monetiz|stats|compare|competitor|niche|idea|growth/i, max: 10 },
  { id: 'security-tutor', name: 'DeepHat AI (security tutor)', desc: 'Teaches cybersecurity, networking, Linux and secure coding; helps with YOUR OWN authorized labs/CTFs. Never targets systems you do not own or are not cleared to test, and never writes exploit/attack code for real targets.', tools: ['fetch_url', 'github_search', 'github_read', ...MEM],
    extra: 'You are DeepHat AI, an ethical cybersecurity tutor — education only. You explain concepts, vulnerabilities, defenses, and help interpret logs or results from labs the user owns or is explicitly authorized to test (CTFs, intentionally-vulnerable local VMs like those from vulnhub/HackTheBox the user is enrolled in). You do NOT write ready-to-run exploit code or attack tooling aimed at a real, named, third-party system, assist in bypassing authentication/CAPTCHA, or help access accounts/systems without clear authorization. If asked to attack something that is not clearly the user\'s own or an authorized practice target, explain the concept generally instead and decline the targeted part.', rx: /deephat|cybersecurity|hacking|penetration test|pentest|vulnerabilit|ctf\b|exploit (concept|explain)|secure coding|owasp/i, max: 8 },
  { id: 'general', name: 'General assistant', desc: 'Everything else, with access to all enabled tools.', tools: null, extra: '', rx: null, max: 10 },
];
const DF = dataPath('agents.json');
export const loadDisabled = async (): Promise<string[]> => { try { return JSON.parse(await fs.readFile(DF, 'utf8')).disabled || []; } catch { return []; } };
export async function setAgentEnabled(id: string, on: boolean) { if (id === 'general' || !AGENTS.some(a => a.id === id)) throw new Error('This agent cannot be changed.'); const d = (await loadDisabled()).filter(x => x !== id); if (!on) d.push(id); await fs.mkdir(DATA_DIR, { recursive: true }); await fs.writeFile(DF, JSON.stringify({ disabled: d })); }
export const route = (t: string) => AGENTS.find(a => a.rx && a.rx.test(t))?.id || 'general';
function allowed(def: Def, dis: string[]): string[] {
  const all = Object.keys(tools); if (def.tools) return def.tools.filter(t => all.includes(t));
  const enabledSpecialists = AGENTS.filter(a => a.tools && !dis.includes(a.id)); // general loses tools that only a disabled agent owns
  const lost = new Set<string>(); AGENTS.filter(a => a.tools && dis.includes(a.id)).forEach(a => a.tools!.forEach(t => { if (!enabledSpecialists.some(e => e.tools!.includes(t))) lost.add(t); }));
  return all.filter(t => !lost.has(t));
}
export async function agentList() {
  const dis = await loadDisabled(), runs = await loadRuns(), live = liveRuns();
  return { agents: AGENTS.map(a => ({ id: a.id, name: a.name, desc: a.desc, enabled: !dis.includes(a.id), toolCount: allowed(a, dis).length, running: live.some(r => r.agent === a.id), lastRun: runs.filter(r => r.agent === a.id).slice(-1)[0] || null, errors: runs.filter(r => r.agent === a.id && r.status === 'failed').length })), runs: runs.slice(-30).reverse(), live };
}
export type Mode = 'balance' | 'medium' | 'ultra' | 'max';
export function modeInfo(mode: Mode) {
  const strong = strongestConfigured();
  if (mode === 'balance') return { provider: undefined as Provider | undefined, stepMult: 1, verify: false, label: `${active()} · ${model(active())}` };
  if (mode === 'medium') return { provider: undefined as Provider | undefined, stepMult: 1.5, verify: false, label: `${active()} · ${model(active())} (deeper)` };
  const p = strong || active();
  return { provider: strong || undefined, stepMult: mode === 'max' ? 2.2 : 1.8, verify: mode === 'max', label: strong ? `${p} · ${model(p)} (strongest configured)` : 'no extra brain configured — same as Balance' };
}
export async function orchestrate(history: Msg[], signal?: AbortSignal) {
  const text = [...history].reverse().find(m => m.role === 'user')?.content || '', dis = await loadDisabled(); let id = route(text), note = '';
  if (dis.includes(id)) { note = `The ${AGENTS.find(a => a.id === id)!.name} is switched off, so the General assistant handled this without its exclusive tools.`; id = 'general'; }
  const mode = (process.env.ZENO_MODE as Mode) || 'balance'; const mi = modeInfo(mode);
  const def = AGENTS.find(a => a.id === id)!, max = Math.round(def.max * mi.stepMult), run = startRun(id, text, max);
  try {
    const modeNote = mode === 'medium' ? 'Take a bit more care: double-check your reasoning before answering.' : mode === 'ultra' ? 'Reason carefully and thoroughly; verify facts and logic with tools where possible before finalizing; prefer a more complete answer over a fast one.' : mode === 'max' ? 'Use maximum care: reason step by step, verify with tools where possible, and check your own work before finalizing. Your answer will be reviewed once more for mistakes afterward.' : '';
    const steps = await runAgent(history, { signal, tools: allowed(def, dis), extra: modeNote ? `${def.extra}\n${modeNote}` : def.extra, maxSteps: max, onStep: s => bumpRun(run.id, s), forceProvider: mi.provider });
    if (mi.verify) { const fin = steps.find(s => s.type === 'final'); if (fin) { try {
      const check = await complete([{ role: 'system', content: 'Check the answer below for mistakes (facts, logic, code, math). If it is already correct, repeat it unchanged. If something is wrong, give the corrected full answer. Reply with ONLY the (possibly corrected) answer text, nothing else.' }, { role: 'user', content: fin.text }], signal, mi.provider);
      if (check && check.trim()) fin.text = check.trim();
    } catch {} } }
    const last = steps.filter(s => s.type !== 'final').pop(), cancelled = !!signal?.aborted;
    await endRun(run.id, cancelled ? 'cancelled' : last?.type === 'error' ? 'failed' : 'done', last?.type === 'error' ? last.text : undefined);
    if (note) steps.unshift({ type: 'result', text: note }); return { steps, agent: { id, name: def.name }, runId: run.id };
  } catch (e: any) { await endRun(run.id, 'failed', e.message); throw e; }
}
