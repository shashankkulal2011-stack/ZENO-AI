// Notification center. ZENO does NOT read other apps' private messages. Notifications arrive ONLY from sources you connect and authorise:
// (1) authenticated POST /api/notifications {action:"add"} from n8n / IFTTT / Pushbullet-style relays / your own scripts, (2) ZENO's own events.
import { promises as fs } from 'fs';
const F = '.data/notifications.json';
export type Note = { id: string; app: string; sender?: string; text: string; ts: number; read: boolean };
type DB = { items: Note[]; mute: boolean; apps: Record<string, { enabled: boolean; sender: boolean }> };
async function load(): Promise<DB> { try { return JSON.parse(await fs.readFile(F, 'utf8')); } catch { return { items: [], mute: false, apps: {} }; } }
async function save(d: DB) { await fs.mkdir('.data', { recursive: true }); await fs.writeFile(F, JSON.stringify(d)); }
export async function list() { const d = await load(); return { ...d, items: d.items.slice(-100).reverse().map(n => ({ ...n, text: n.text })) }; }
export async function add(app: string, text: string, sender?: string) {
  const d = await load(); const a = (d.apps[app] ||= { enabled: true, sender: true }); if (!a.enabled) return { skipped: 'app disabled' };
  const n: Note = { id: crypto.randomUUID().slice(0, 8), app: String(app).slice(0, 40), sender: a.sender && sender ? String(sender).slice(0, 60) : undefined, text: String(text).slice(0, 1000), ts: Date.now(), read: false };
  d.items = [...d.items, n].slice(-200); await save(d); return n;
}
export async function patch(p: any) {
  const d = await load();
  if (typeof p.mute === 'boolean') d.mute = p.mute;
  if (p.app) d.apps[p.app] = { enabled: p.enabled ?? d.apps[p.app]?.enabled ?? true, sender: p.sender ?? d.apps[p.app]?.sender ?? true };
  if (p.markRead) d.items.forEach(n => { if (n.id === p.markRead || p.markRead === 'all') n.read = true; });
  if (p.clear) d.items = [];
  await save(d); return list();
}
export async function readIt() { const d = await load(); const n = [...d.items].reverse().find(x => !x.read) || d.items[d.items.length - 1]; if (!n) return null; n.read = true; await save(d); return n; } // content is returned ONLY when you ask ("ZENO, read it")
