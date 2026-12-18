// File-backed memory for local use. On Vercel the filesystem is ephemeral: swap this for Postgres (Neon/Supabase).
import { promises as fs } from 'fs';
import path from 'path';
import { dataPath } from './data-dir';
const FILE = process.env.MEMORY_FILE || dataPath('memory.json');
export type Mem = { id: string; scope: 'personal' | 'project'; text: string; at: string };
const SECRET = /(api[_-]?key|secret|password|token|sk-[a-z0-9]{10,}|AIza[0-9A-Za-z_-]{20,})/i;
export const listMem = async (): Promise<Mem[]> => { try { return JSON.parse(await fs.readFile(FILE, 'utf8')); } catch { return []; } };
const save = async (m: Mem[]) => { await fs.mkdir(path.dirname(FILE), { recursive: true }); await fs.writeFile(FILE, JSON.stringify(m, null, 1)); };
export async function addMem(text: string, scope: Mem['scope'] = 'personal') {
  if (SECRET.test(text)) throw new Error('Refused: memory must not contain secrets.');
  const m = await listMem(); const dup = m.find(x => x.text.trim().toLowerCase() === text.trim().toLowerCase()); if (dup) return dup; const e = { id: crypto.randomUUID(), scope, text: text.slice(0, 500), at: new Date().toISOString() };
  await save([...m, e]); return e;
}
export const delMem = async (id?: string) => save(id ? (await listMem()).filter(x => x.id !== id) : []);
