// Multi-provider brain with fallback. Keys stay server-side.
import './secrets';
export type Msg = { role: 'system' | 'user' | 'assistant'; content: string };
export const PROVIDERS = ['gemini', 'anthropic', 'openai', 'groq', 'openrouter', 'ollama'] as const; export type Provider = typeof PROVIDERS[number];
const env = (x: string) => process.env[x] || '';
export const KEY: Record<Provider, string> = { gemini: 'GEMINI_API_KEY', anthropic: 'ANTHROPIC_API_KEY', openai: 'OPENAI_API_KEY', groq: 'GROQ_API_KEY', openrouter: 'OPENROUTER_API_KEY', ollama: 'OLLAMA_URL' };
const DEF: Record<Provider, string> = { gemini: 'gemini-3.5-flash-lite', anthropic: 'claude-sonnet-5-5', openai: 'gpt-5-mini', groq: 'llama-3.3-70b-versatile', openrouter: 'google/gemini-2.5-flash', ollama: 'llama3.2' };
export const model = (p: Provider) => env(`${p.toUpperCase()}_MODEL`) || DEF[p];
export const configured = (p: Provider) => p === 'ollama' ? true : !!env(KEY[p]); // Ollama has no key — "configured" just means you chose to try it
export const active = (): Provider => ((PROVIDERS as readonly string[]).includes(env('AI_PROVIDER')) ? env('AI_PROVIDER') : 'gemini') as Provider;
export let lastUsed = '';
export const providerStatus = () => ({ gemini: configured('gemini'), anthropic: configured('anthropic'), openai: configured('openai'), groq: configured('groq'), openrouter: configured('openrouter'),
  pexels: !!env('PEXELS_API_KEY'), active: active(), model: model(active()), lastUsed,
  providers: Object.fromEntries(PROVIDERS.map(p => [p, { configured: configured(p), model: model(p) }])) });
async function post(url: string, init: RequestInit, signal?: AbortSignal) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 90000); signal?.addEventListener('abort', () => ctl.abort());
  try {
    const r = await fetch(url, { ...init, signal: ctl.signal }); if (!r.ok) throw new Error(`Provider ${r.status}: ${(await r.text()).slice(0, 200)}`); return r.json();
  } catch (e: any) { if (e.name === 'AbortError' && !signal?.aborted) throw new Error('The AI took too long to answer.'); throw e; } finally { clearTimeout(t); }
}
const merge = (m: Msg[]) => m.reduce<Msg[]>((a, x) => { const l = a[a.length - 1]; if (l && l.role === x.role) l.content += '\n\n' + x.content; else a.push({ ...x }); return a; }, []);
export type Opts = { thinking?: string; maxTokens?: number };
async function call(p: Provider, msgs: Msg[], signal?: AbortSignal, o: Opts = {}): Promise<string> {
  const key = env(KEY[p]); if (!key) throw new Error(`${KEY[p]} is not set`); const m = model(p); const sys = msgs.filter(x => x.role === 'system').map(x => x.content).join('\n'); const chat = msgs.filter(x => x.role !== 'system');
  if (p === 'gemini') {
    const body: any = { systemInstruction: { parts: [{ text: sys }] }, contents: chat.map(x => ({ role: x.role === 'user' ? 'user' : 'model', parts: [{ text: x.content }] })) };
    const go = (b: any) => post(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(b) }, signal);
    let j: any; const th = o.thinking || env('GEMINI_THINKING');
    if (th) { try { j = await go({ ...body, generationConfig: { thinkingConfig: { thinkingLevel: th } } }); } catch (e: any) { if (/Provider 400/.test(e.message)) j = await go(body); else throw e; } } else j = await go(body);
    return j.candidates?.[0]?.content?.parts?.map((x: any) => x.text).filter(Boolean).join('') ?? '';
  }
  if (p === 'anthropic') {
    const j = await post('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model: m, max_tokens: o.maxTokens || 4096, system: sys, messages: merge(chat) }) }, signal);
    return (j.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
  }
  if (p === 'ollama') {
    const base = (env('OLLAMA_URL') || 'http://127.0.0.1:11434').replace(/\/$/, '');
    const r = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: m, stream: false, messages: msgs, ...(o.maxTokens ? { options: { num_predict: o.maxTokens } } : {}) }), signal }).catch(e => { throw new Error(/ECONNREFUSED|fetch failed/.test(String(e.message)) ? `Ollama is not running at ${base}. Install it from ollama.com and run "ollama pull ${m}" once.` : e.message); });
    if (!r.ok) throw new Error(`Ollama ${r.status}: ${(await r.text()).slice(0, 200)}`); const j = await r.json(); return j.message?.content ?? '';
  }
  const url = p === 'openai' ? 'https://api.openai.com/v1/chat/completions' : p === 'groq' ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://openrouter.ai/api/v1/chat/completions';
  const j = await post(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ model: m, messages: msgs, ...(o.maxTokens && p !== 'openai' ? { max_tokens: o.maxTokens } : {}) }) }, signal);
  return j.choices?.[0]?.message?.content ?? '';
}
export const PRIORITY: Provider[] = ['anthropic', 'openai', 'gemini', 'openrouter', 'groq', 'ollama'];
export const strongestConfigured = (): Provider | null => PRIORITY.find(configured) || null;
export async function complete(msgs: Msg[], signal?: AbortSignal, only?: Provider, o: Opts = {}): Promise<string> {
  const localFirst = env('OLLAMA_LOCAL_FIRST') === '1' && configured('ollama');
  const order = only ? [only] : (localFirst ? ['ollama' as Provider, ...PROVIDERS.filter(p => p !== 'ollama')] : [active(), ...PROVIDERS.filter(p => p !== active())]).filter(configured);
  if (!order.length) throw new Error('No AI key is set. Open Settings and add one.');
  let err: any;
  for (const p of order) { try { const out = await call(p, msgs, signal, o); lastUsed = p; return out; } catch (e: any) { if (signal?.aborted) throw e; err = new Error(`${p}: ${e.message}`); } }
  throw err;
}
