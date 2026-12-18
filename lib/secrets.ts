// Settings + API keys that persist across restarts. Keys are encrypted at rest (AES-256-GCM, key derived from your access password).
import fs from 'fs'; import crypto from 'crypto';
import { dataPath, DATA_DIR } from './data-dir';
const SF = dataPath('secrets.enc'), PF = dataPath('settings.json'), TF = dataPath('provider-tests.json');
export const SECRET_KEYS = ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GROQ_API_KEY', 'OPENROUTER_API_KEY', 'PEXELS_API_KEY', 'PIXABAY_API_KEY', 'UNSPLASH_ACCESS_KEY', 'GOOGLE_CLIENT_SECRET', 'GITHUB_TOKEN', 'VANCEAI_API_KEY', ];
export const PLAIN_KEYS = ['AI_PROVIDER', 'GEMINI_MODEL', 'ANTHROPIC_MODEL', 'OPENAI_MODEL', 'GROQ_MODEL', 'OPENROUTER_MODEL', 'GOOGLE_CLIENT_ID', 'BRIEFING_HOUR', 'AUTO_UPLOAD_PRIVATE', 'N8N_URL', 'COMFY_URL', 'GEMINI_IMAGE_MODEL', 'OPENAI_IMAGE_MODEL', 'ZENO_VOICE_UNLOCK', 'OPENAI_MODEL', 'ANTHROPIC_MODEL', 'OLLAMA_URL', 'OLLAMA_MODEL', 'OLLAMA_LOCAL_FIRST', 'ZENO_AUTOSTART', 'ZENO_WAKE_WORD', 'ZENO_MODE', 'PREFERRED_TTS', 'ZENO_CLAP', 'ZENO_CLAP_SENS', 'ZENO_CLAP_GAP', 'ZENO_WAKE_SLEEP', 'ZENO_CLOSE_TO_TRAY', 'ZENO_TASK_VOICE', 'WHISPER_PATH', 'ZENO_NOTIFY_MUTE', 'ZENO_NOTIFY_APPS', 'ZENO_IMAGE_BACKEND', 'ZENO_COMPUTER_CONTROL', 'COMFY_WIDTH', 'COMFY_HEIGHT', 'COMFY_CHECKPOINT'];
const k = () => crypto.scryptSync(process.env.ZENO_ACCESS_TOKEN || 'x', 'zeno-v1', 32);
function readSecrets(): Record<string, string> {
  if (!fs.existsSync(SF)) return {};
  const b = fs.readFileSync(SF);
  if (b.length < 29) throw new Error("Encrypted settings file is invalid.");
  const d = crypto.createDecipheriv("aes-256-gcm", k(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"));
}

function writeSecrets(o: Record<string, string>) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k(), iv), ct = Buffer.concat([c.update(JSON.stringify(o), 'utf8'), c.final()]);
  fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(SF, Buffer.concat([iv, c.getAuthTag(), ct]));
}
const readJson = (f: string): any => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
export function applyStored() {
  const p = readJson(PF), s = readSecrets();
  for (const x of PLAIN_KEYS) if (p[x] !== undefined && p[x] !== '') process.env[x] = String(p[x]);
  for (const x of SECRET_KEYS) if (s[x]) process.env[x] = s[x];
}
export function saveSettings(set: Record<string, any>, clear: string[] = []) {
  const p = readJson(PF), s = readSecrets();
  for (const [key, v] of Object.entries(set || {})) {
    const val = String(v ?? '').trim(); if (val.length > 400 || /[\r\n]/.test(val)) throw new Error(`Bad value for ${key}`);
    if (SECRET_KEYS.includes(key)) { if (val) s[key] = val; } else if (PLAIN_KEYS.includes(key)) p[key] = val; else throw new Error(`Unknown setting ${key}`);
  }
  for (const key of clear) { if (SECRET_KEYS.includes(key)) { delete s[key]; delete process.env[key]; } else if (PLAIN_KEYS.includes(key)) delete p[key]; }
  writeSecrets(s); fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(PF, JSON.stringify(p, null, 1)); applyStored();
}
export function settingsView() {
  const s = readSecrets(), out: any = { secrets: {}, plain: {} };
  for (const x of SECRET_KEYS) { const v = process.env[x] || ''; out.secrets[x] = { set: !!v, mask: v ? '••••' + v.slice(-4) : '', source: s[x] ? 'saved in Zeno' : v ? '.env.local' : '' }; }
  for (const x of PLAIN_KEYS) out.plain[x] = process.env[x] || ''; return out;
}
export const getTests = (): Record<string, { ok: boolean; at: string; error?: string }> => readJson(TF);
export function recordTest(p: string, r: { ok: boolean; error?: string }) { const t = getTests(); t[p] = { ...r, at: new Date().toISOString() }; fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(TF, JSON.stringify(t)); }
applyStored();
