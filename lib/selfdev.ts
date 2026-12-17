// Controlled self-development. ZENO edits a COPY of its own source in .data/selfdev/work. Nothing touches the live app until you approve a deploy.
// Deploy = backup live files -> new git branch dev/<time> -> copy approved files -> commit. Rollback = back to the previous branch. AI code never executes commands.
import { promises as fs } from 'fs'; import path from 'path'; import { spawn } from 'child_process'; import { lineDiff } from './workspace';
const LIVE = () => process.cwd(), SB = () => path.join(LIVE(), '.data', 'selfdev', 'work'), ST = () => path.join(LIVE(), '.data', 'selfdev', 'state.json');
const DIRS = ['app', 'lib', 'components', 'electron', 'tests', 'docs', 'public'], FILES = ['README.md', 'next.config.js', 'tsconfig.json', 'Zeno.bat', 'Install-Voice.bat'];
const PROTECTED = ['lib/selfdev.ts', 'lib/workspace.ts', 'lib/computer.ts', 'lib/auth.ts', 'lib/secrets.ts', 'lib/netsafe.ts', 'electron/main.js', 'electron/preload.js', 'app/api/selfdev/route.ts', 'app/api/computer/route.ts', 'package.json'];   // security-critical: only a human may change these
const OKEXT = /\.(ts|tsx|js|jsx|json|css|md|bat|html)$/;
const SKIPD = new Set(['node_modules', '.next', '.data', '.git', 'assets']);
const rel = (p: string) => p.split(path.sep).join('/');
export function checkPath(p: string) { const r = rel(path.normalize(String(p))).replace(/^\/+/, ''); if (r.startsWith('..') || path.isAbsolute(r)) throw new Error('Bad path.'); if (PROTECTED.includes(r)) throw new Error(`${r} is security-critical and can only be changed by a human.`); if (!OKEXT.test(r)) throw new Error('File type not allowed.'); if (!DIRS.some(d => r.startsWith(d + '/')) && !FILES.includes(r)) throw new Error('Only app, lib, components, electron, tests, docs, public and a few root files can be edited.'); return r; }
export function sh(cmd: string, args: string[], cwd: string, ms = 180000) { return new Promise<{ code: number | null; out: string }>(res => { let out = ''; const win = process.platform === 'win32'; const p = spawn(win && cmd === 'npx' ? 'npx.cmd' : cmd, args, { cwd, shell: win && cmd === 'npx', windowsHide: true }); p.stdout.on('data', d => out = (out + d).slice(-12000)); p.stderr.on('data', d => out = (out + d).slice(-12000)); const t = setTimeout(() => { p.kill(); out += '\n[timeout]'; }, ms); p.on('error', e => { clearTimeout(t); res({ code: -1, out: e.message }); }); p.on('close', c => { clearTimeout(t); res({ code: c, out }); }); }); }
const state = async () => { try { return JSON.parse(await fs.readFile(ST(), 'utf8')); } catch { return {}; } };
const saveState = async (s: any) => { await fs.mkdir(path.dirname(ST()), { recursive: true }); await fs.writeFile(ST(), JSON.stringify(s)); };
async function copyTree(src: string, dst: string) { for (const e of await fs.readdir(src, { withFileTypes: true })) { if (SKIPD.has(e.name) && !(e.name === 'assets' && src === LIVE())) continue; const s = path.join(src, e.name), d = path.join(dst, e.name); if (e.isDirectory()) { await fs.mkdir(d, { recursive: true }); await copyTree(s, d); } else if (!/\.(zip|ico|png|jpg)$/i.test(e.name) || src.includes('public')) await fs.copyFile(s, d); } }
export async function listFiles(root = SB()) { const out: string[] = []; async function walk(d: string) { for (const e of await fs.readdir(d, { withFileTypes: true }).catch(() => [])) { if (SKIPD.has(e.name)) continue; const p = path.join(d, e.name); if (e.isDirectory()) await walk(p); else { const r = rel(path.relative(root, p)); if (OKEXT.test(r)) out.push(r); } } } await walk(root); return out; }
export async function prepare() {
  await fs.rm(SB(), { recursive: true, force: true }); await fs.mkdir(SB(), { recursive: true }); for (const d of DIRS) await fs.mkdir(path.join(SB(), d), { recursive: true }).catch(() => {});
  for (const d of DIRS) { const s = path.join(LIVE(), d); if (await fs.stat(s).then(x => x.isDirectory()).catch(() => false)) await copyTree(s, path.join(SB(), d)); } for (const f of [...FILES, 'package.json', 'package-lock.json']) await fs.copyFile(path.join(LIVE(), f), path.join(SB(), f)).catch(() => {});
  try { await fs.symlink(path.join(LIVE(), 'node_modules'), path.join(SB(), 'node_modules'), 'junction'); } catch {}
  const g = (a: string[]) => sh('git', ['-c', 'user.name=ZENO', '-c', 'user.email=zeno@local', ...a], SB()); await g(['init']); await fs.writeFile(path.join(SB(), '.gitignore'), 'node_modules\n.next\n'); await g(['add', '-A']); await g(['commit', '-m', 'sandbox baseline = live app']);
  await saveState({ ...(await state()), prepared: Date.now(), tests: null }); return { files: (await listFiles()).length };
}
export async function readSandbox(r: string) { return (await fs.readFile(path.join(SB(), checkPathRead(r)), 'utf8')).slice(0, 24000); }
const checkPathRead = (p: string) => { const r = rel(path.normalize(String(p))).replace(/^\/+/, ''); if (r.startsWith('..') || path.isAbsolute(r)) throw new Error('Bad path.'); return r; };
export async function writeSandbox(p: string, content: string) { const r = checkPath(p); const f = path.join(SB(), r); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, content); await saveState({ ...(await state()), tests: null }); return r; }
export async function changed() {   // files that differ from the live app
  const out: { path: string; isNew: boolean; diff: any[] }[] = [];
  for (const f of await listFiles()) { const a = await fs.readFile(path.join(LIVE(), f), 'utf8').catch(() => null); const b = await fs.readFile(path.join(SB(), f), 'utf8'); if (a !== b) out.push({ path: f, isNew: a === null, diff: lineDiff(a ?? '', b).slice(0, 400) }); } return out;
}
export async function test() {
  const results: { name: string; ok: boolean; out: string }[] = []; const ch = await changed();
  for (const c of ch.filter(c => /\.js$/.test(c.path))) { const r = await sh('node', ['--check', c.path], SB(), 30000); results.push({ name: 'syntax ' + c.path, ok: r.code === 0, out: r.out.slice(0, 400) }); }
  const t = await sh('npx', ['tsc', '--noEmit'], SB(), 240000); results.push({ name: 'type-check (tsc)', ok: t.code === 0, out: t.out.slice(0, 1500) });
  const tf = (await fs.readdir(path.join(SB(), 'tests')).catch(() => [] as string[])).filter(f => f.endsWith('.test.js')).map(f => 'tests/' + f);
  const u = tf.length ? await sh('node', ['--test', ...tf], SB(), 120000) : { code: 0, out: 'no tests found' }; results.push({ name: 'unit tests', ok: u.code === 0 || /no test/i.test(u.out), out: u.out.slice(-600) });
  const ok = results.every(r => r.ok); await saveState({ ...(await state()), tests: { ok, at: Date.now() } }); return { ok, results };
}
export async function deploy(approved: boolean) {
  if (!approved) throw new Error('Approval required.'); const st = await state(); if (!st.tests?.ok) throw new Error('Run the sandbox tests first; deploy is only allowed after they pass.'); const ch = await changed(); if (!ch.length) throw new Error('Nothing changed.');
  const g = (a: string[]) => sh('git', ['-c', 'user.name=ZENO', '-c', 'user.email=zeno@local', ...a], LIVE(), 60000); const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  if (!(await fs.stat(path.join(LIVE(), '.git')).catch(() => null))) { await g(['init']); await g(['add', '-A']); await g(['commit', '-m', 'ZENO baseline before self-development']); }
  const prev = (await g(['rev-parse', '--abbrev-ref', 'HEAD'])).out.trim(); await g(['add', '-A']); await g(['commit', '-m', 'snapshot before self-development']);   // may say "nothing to commit": fine
  const bk = path.join(LIVE(), '.data', 'backups', '_self', stamp); for (const c of ch) { const old = path.join(LIVE(), c.path); if (await fs.stat(old).catch(() => null)) { await fs.mkdir(path.dirname(path.join(bk, c.path)), { recursive: true }); await fs.copyFile(old, path.join(bk, c.path)); } }
  const br = 'dev/' + stamp; const mk = await g(['checkout', '-b', br]); if (/fatal|error/i.test(mk.out)) throw new Error('Could not create the development branch: ' + mk.out.slice(0, 200));
  for (const c of ch) { const dst = path.join(LIVE(), c.path); await fs.mkdir(path.dirname(dst), { recursive: true }); await fs.copyFile(path.join(SB(), c.path), dst); }
  await g(['add', '-A']); await g(['commit', '-m', `ZENO self-development: ${ch.map(c => c.path).join(', ').slice(0, 200)}`]); await fs.mkdir(path.join(LIVE(), '.data'), { recursive: true }); await fs.writeFile(path.join(LIVE(), '.data', 'needs-rebuild'), '1');
  await saveState({ ...st, last: { branch: br, prev, files: ch.map(c => c.path), at: Date.now(), backup: bk } }); return { branch: br, previous: prev, files: ch.map(c => c.path), note: 'Deployed to a new git branch. Restart ZENO with Zeno.bat so it rebuilds. To undo: Rollback.' };
}
export async function rollback() {
  const st = await state(); const l = st.last; if (!l) throw new Error('No self-development deploy to roll back.'); const g = (a: string[]) => sh('git', a, LIVE(), 60000);
  const r = await g(['checkout', l.prev]); if (/error|fatal/i.test(r.out)) { for (const f of l.files) { const b = path.join(l.backup, f); if (await fs.stat(b).catch(() => null)) await fs.copyFile(b, path.join(LIVE(), f)); } }   // fallback: restore from file backups
  await fs.writeFile(path.join(LIVE(), '.data', 'needs-rebuild'), '1'); await saveState({ ...st, last: null }); return { restored: l.prev, note: 'Rolled back. Restart ZENO so it rebuilds.' };
}
export async function status() { const s = await state(); return { prepared: !!s.prepared, tests: s.tests || null, last: s.last || null, protectedFiles: PROTECTED }; }
