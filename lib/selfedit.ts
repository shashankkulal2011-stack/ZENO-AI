// Lets Zeno improve its own code, safely: user approval (enforced in agent.ts), backup, type-check, auto-revert, undo.
import { promises as fs } from 'fs'; import path from 'path'; import { execFile } from 'child_process';
const ROOT = process.cwd();
const ALLOW = /^(lib|app)\/[\w./-]+\.(ts|tsx|css)$/;
const DENY = /^(lib\/auth\.ts|lib\/selfedit\.ts|app\/api\/approve\/|app\/api\/chat\/|lib\/autopilot\.ts|app\/api\/autopilot\/)/; // security + approval gate are off-limits
function safe(file: string, write: boolean) {
  const f = String(file).replace(/\\/g, '/').replace(/^\.\//, '');
  if (f.includes('..') || !ALLOW.test(f)) throw new Error('That file is not allowed.');
  if (write && DENY.test(f)) throw new Error('This file is protected and cannot be edited by Zeno.');
  return f;
}
async function walk(d: string): Promise<string[]> {
  const out: string[] = [];
  for (const e of await fs.readdir(path.join(ROOT, d), { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) out.push(...await walk(p)); else if (ALLOW.test(p)) out.push(p); }
  return out;
}
export const listSource = async () => [...await walk('lib'), ...await walk('app')];
export const readSource = async (file: string) => (await fs.readFile(path.join(ROOT, safe(file, false)), 'utf8')).slice(0, 20000);
const typecheck = () => new Promise<string>(res => execFile(process.execPath, [path.join(ROOT, 'node_modules/typescript/bin/tsc'), '--noEmit', '-p', '.'],
  { cwd: ROOT, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, timeout: 120000, maxBuffer: 1e6 }, (err, out) => res(err ? String(out || err) : '')));
const errCount = (s: string) => (s.match(/error TS/g) || []).length;
export async function applyEdit(file: string, oldS: string, newS: string) {
  const f = safe(file, true), abs = path.join(ROOT, f), src = await fs.readFile(abs, 'utf8');
  if (!oldS || src.split(oldS).length !== 2) throw new Error('"old" text must appear exactly once in the file.');
  if (newS.length > 6000) throw new Error('Edit too large. Make smaller edits.');
  const before = errCount(await typecheck());
  const dir = path.join(ROOT, '.data/backups', String(Date.now())); await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, 'orig'), src); await fs.writeFile(path.join(dir, 'meta.json'), JSON.stringify({ file: f }));
  await fs.writeFile(abs, src.replace(oldS, () => newS));
  const out = await typecheck();
  if (errCount(out) > before) { await fs.writeFile(abs, src); throw new Error('Edit reverted because it adds code errors:\n' + out.slice(0, 500)); }
  await fs.writeFile(path.join(ROOT, '.data/needs-rebuild'), '1');
  return `Edited ${f} and checked it for errors. Close Zeno and open it again with Zeno.bat to use the change (it rebuilds by itself). Say "undo" to roll back.`;
}
export async function rollback() {
  const base = path.join(ROOT, '.data/backups'); const dirs = (await fs.readdir(base).catch(() => [])).sort().reverse();
  if (!dirs.length) throw new Error('Nothing to undo.');
  const d = path.join(base, dirs[0]); const { file } = JSON.parse(await fs.readFile(path.join(d, 'meta.json'), 'utf8'));
  await fs.writeFile(path.join(ROOT, safe(file, true)), await fs.readFile(path.join(d, 'orig'), 'utf8')); await fs.rm(d, { recursive: true });
  await fs.writeFile(path.join(ROOT, '.data/needs-rebuild'), '1'); return `Restored ${file}. Restart Zeno with Zeno.bat to apply.`;
}
