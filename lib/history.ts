import { promises as fs } from 'fs';
import { dataPath, DATA_DIR } from './data-dir';
const F = dataPath('history.json');
export type H = { role: 'user' | 'assistant'; content: string; at: string };
export const loadHistory = async (): Promise<H[]> => { try { return JSON.parse(await fs.readFile(F, 'utf8')); } catch { return []; } };
export async function appendHistory(...m: { role: 'user' | 'assistant'; content: string }[]) { const h = [...await loadHistory(), ...m.map(x => ({ ...x, content: x.content.slice(0, 4000), at: new Date().toISOString() }))].slice(-300); await fs.mkdir(DATA_DIR, { recursive: true }); await fs.writeFile(F, JSON.stringify(h)); }
export const clearHistory = () => fs.rm(F, { force: true });
