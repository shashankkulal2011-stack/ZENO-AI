// ZENO thinking pipeline. Each mode REALLY changes what runs: number of stages, which provider, reasoning level, token budget.
// Models are NOT run in parallel for every question: parallel drafts happen only in MAX mode, on complex tasks, with 2+ configured brains.
import crypto from 'crypto';
import { complete, configured, model, PROVIDERS, active, type Msg, type Provider } from './brain';

export type Kind = 'chat' | 'code' | 'research' | 'plan' | 'creative';
export type Stage = { stage: string; provider: string; model: string; ms: number; note?: string };
export type ThinkResult = { text: string; stages: Stage[]; mode: string; kind: Kind; cached: boolean; plan: string };

export function classify(t: string): Kind {
  if (/```|\b(code|function|bug|error|debug|script|html|css|react|python|javascript|typescript|api|database|sql|app|website|game|compile|refactor)\b/i.test(t)) return 'code';
  if (/\b(research|compare|latest|news|study|sources?|analy[sz]e|market|trend)/i.test(t)) return 'research';
  if (/\b(plan|roadmap|strategy|schedule|steps to|project)\b/i.test(t)) return 'plan';
  if (/\b(story|script|poem|song|lyrics|caption|title)\b/i.test(t)) return 'creative';
  return 'chat';
}

// Preference order per task kind. Order only matters among brains the user actually configured.
const PREF: Record<Kind, Provider[]> = {
  code: ['anthropic', 'openai', 'gemini', 'openrouter', 'groq', 'ollama'],
  research: ['gemini', 'openai', 'anthropic', 'openrouter', 'groq', 'ollama'],
  plan: ['anthropic', 'openai', 'gemini', 'openrouter', 'groq', 'ollama'],
  creative: ['anthropic', 'gemini', 'openai', 'openrouter', 'groq', 'ollama'],
  chat: ['gemini', 'groq', 'openai', 'anthropic', 'openrouter', 'ollama'],
};
const FAST: Provider[] = ['groq', 'gemini', 'openrouter', 'openai', 'anthropic', 'ollama'];
const ok = () => PROVIDERS.filter(configured);
export const pick = (kind: Kind, fast = false, avoid?: string): Provider | undefined => {
  const list = (fast ? FAST : PREF[kind]).filter(configured);
  return list.find(p => p !== avoid) || list[0];
};

export const MODE_CFG = {
  balance: { stages: 1, thinking: 'low', maxTokens: 1024, label: 'Balance: 1 pass, fast brain, low reasoning, 1K tokens' },
  medium: { stages: 2, thinking: 'medium', maxTokens: 2048, label: 'Medium: plan + answer, medium reasoning, 2K tokens' },
  ultra: { stages: 3, thinking: 'high', maxTokens: 4096, label: 'Ultra: plan + task-routed draft + verification by a different brain when available' },
  max: { stages: 5, thinking: 'high', maxTokens: 8192, label: 'MAX: plan, parallel drafts (if 2+ brains), critique, revise, final merge' },
} as const;
export type Mode = keyof typeof MODE_CFG;
export const asMode = (m?: string): Mode => (m && m in MODE_CFG ? m : 'balance') as Mode;

// Small in-memory cache (identical request + mode + brains => no repeated API usage). Max 60 entries, 15 minutes.
const cache = new Map<string, { t: number; v: ThinkResult }>();
const key = (msgs: Msg[], mode: string) => crypto.createHash('sha1').update(mode + '|' + ok().join(',') + '|' + JSON.stringify(msgs)).digest('hex');

export async function think(msgs: Msg[], modeIn: string | undefined, signal?: AbortSignal, onStage?: (s: Stage) => void, opts: { noCache?: boolean; maxTokens?: number; json?: boolean } = {}): Promise<ThinkResult> {
  const mode = asMode(modeIn), cfg = MODE_CFG[mode];
  const ask = msgs.filter(m => m.role === 'user').slice(-1)[0]?.content || ''; const kind = classify(ask);
  const k = key(msgs, mode); const hit = cache.get(k);
  if (!opts.noCache && hit && Date.now() - hit.t < 15 * 60000) { onStage?.({ stage: 'cache hit', provider: 'local', model: '-', ms: 0 }); return { ...hit.v, cached: true }; }
  if (!ok().length) throw new Error('No AI brain is configured. Open Settings and add a free Gemini or Groq key (or start Ollama).');
  const stages: Stage[] = [];
  const run = async (stage: string, p: Provider | undefined, m: Msg[], note?: string) => {
    const t0 = Date.now(); const out = await complete(m, signal, p, { thinking: cfg.thinking, maxTokens: opts.maxTokens || cfg.maxTokens });
    const used = p || active(); const s = { stage, provider: used, model: model(used), ms: Date.now() - t0, note }; stages.push(s); onStage?.(s); return out;
  };
  const sys: Msg = { role: 'system', content: 'You are ZENO, a precise, practical AI assistant. Be correct before being fluent. If unsure, say so. Never invent facts, links or numbers.' };
  const convo = msgs.filter(m => m.role !== 'system');
  let plan = '', text = '';
  const fastP = pick(kind, true), mainP = mode === 'balance' ? fastP : pick(kind);

  if (cfg.stages >= 2 && !opts.json) plan = await run('plan', fastP, [sys, ...convo, { role: 'user', content: 'Before answering, write a SHORT numbered plan (max 6 lines) for how to answer the request above. Plan only.' }]);
  const withPlan: Msg[] = plan ? [sys, ...convo, { role: 'user', content: `Internal plan (follow it, do not repeat it):\n${plan}\n\nNow answer the original request fully.` }] : [sys, ...convo];

  if (mode === 'max' && (kind === 'code' || kind === 'research' || kind === 'plan') && ok().length >= 2) {
    const a = pick(kind), b = pick(kind, false, a);
    const [d1, d2] = await Promise.all([run('draft A', a, withPlan), run('draft B (parallel)', b, withPlan)]);
    text = await run('merge', a, [sys, { role: 'user', content: `Request:\n${ask}\n\nDraft A:\n${d1}\n\nDraft B:\n${d2}\n\nMerge into ONE best answer. Keep only what is correct; resolve conflicts, and state any disagreement you could not resolve.` }]);
  } else text = await run('answer', mainP, withPlan);

  if (cfg.stages >= 3) {
    const checker = pick(kind, false, stages[stages.length - 1].provider);
    const verdict = await run('verify', checker, [sys, { role: 'user', content: `Request:\n${ask}\n\nProposed answer:\n${text}\n\nCheck it for factual errors, bugs, missing steps and unsupported claims. Reply "OK" if fine; otherwise list the concrete problems only.` }],
      checker === stages[stages.length - 1].provider ? 'same brain (only one configured)' : 'different brain');
    if (!/^\s*ok\b/i.test(verdict)) text = await run('revise', mainP, [sys, { role: 'user', content: `Request:\n${ask}\n\nDraft:\n${text}\n\nReviewer problems:\n${verdict}\n\nProduce the corrected final answer only. If the draft is JSON, output valid JSON only, in the same format.` }]);
  }
  if (mode === 'max') {
    const final = await run('final check', pick(kind), [sys, { role: 'user', content: `Request:\n${ask}\n\nAnswer:\n${text}\n\nLast pass: fix remaining mistakes and tighten wording. Output the final answer only. If the answer is JSON, keep it valid JSON with no extra text.` }]);
    if (final.trim().length > 20) text = final;
  }
  const res: ThinkResult = { text, stages, mode, kind, cached: false, plan };
  cache.set(k, { t: Date.now(), v: res }); if (cache.size > 60) cache.delete(cache.keys().next().value as string);
  return res;
}

// Ask for strict JSON (used by builders, storyboard, codex edits). Tolerates ```json fences and prose around the JSON.
export function extractJson(t: string): any {
  const f = t.match(/```(?:json)?\s*([\s\S]*?)```/); const body = f ? f[1] : t; const a = body.indexOf('{'), b = body.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('The AI did not return valid JSON. Try again or use a stronger mode.');
  return JSON.parse(body.slice(a, b + 1));
}
