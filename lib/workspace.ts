// Coding workspace. Projects live in .data/projects/<name>. Every write is backed up first; rollback restores. Commands need explicit approval and are filtered.
import { promises as fs } from 'fs'; import path from 'path'; import { spawn } from 'child_process'; import { dataPath } from './data-dir';
const ROOT = () => dataPath('projects'), BK = () => dataPath('backups');
const SKIP = new Set(['node_modules', '.git', '.next', '.backups', 'dist', '__pycache__']);
export const safeName = (n: string) => { const s = String(n || '').trim().replace(/[^a-zA-Z0-9_-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); if (!s) throw new Error('Give the project a name (letters, numbers, - and _).'); return s; };
export const projDir = (n: string) => path.join(ROOT(), safeName(n));
function inside(project: string, rel: string) { const base = projDir(project); const p = path.resolve(base, String(rel || '').replace(/^[/\\]+/, '')); if (p !== base && !p.startsWith(base + path.sep)) throw new Error('That path is outside the project.'); return p; }
export async function listProjects() { await fs.mkdir(ROOT(), { recursive: true }); return (await fs.readdir(ROOT(), { withFileTypes: true })).filter(e => e.isDirectory()).map(e => e.name); }
export async function createProject(n: string) { const d = projDir(n); await fs.mkdir(d, { recursive: true }); return safeName(n); }
export async function tree(project: string) {
  const out: { path: string; type: 'file' | 'dir'; size?: number }[] = []; const base = projDir(project);
  async function walk(d: string) { if (out.length > 400) return; for (const e of await fs.readdir(d, { withFileTypes: true }).catch(() => [])) { if (SKIP.has(e.name)) continue; const p = path.join(d, e.name), rel = path.relative(base, p).replace(/\\/g, '/');
    if (e.isDirectory()) { out.push({ path: rel, type: 'dir' }); await walk(p); } else out.push({ path: rel, type: 'file', size: (await fs.stat(p)).size }); } }
  await walk(base); return out;
}
export async function readProjectFile(project: string, rel: string) { const p = inside(project, rel); const st = await fs.stat(p); if (st.size > 400000) throw new Error('File is larger than 400 KB.'); return fs.readFile(p, 'utf8'); }
export async function writeProjectFile(project: string, rel: string, content: string) {
  const p = inside(project, rel); await fs.mkdir(path.dirname(p), { recursive: true }); let stamp = '';
  try { const old = await fs.readFile(p, 'utf8'); stamp = String(Date.now()); const b = path.join(BK(), safeName(project), stamp, rel); await fs.mkdir(path.dirname(b), { recursive: true }); await fs.writeFile(b, old); } catch {}
  await fs.writeFile(p, content, 'utf8'); return { backup: stamp || null };
}
export async function backups(project: string) {
  const d = path.join(BK(), safeName(project)); const out: { stamp: string; files: string[] }[] = [];
  for (const s of (await fs.readdir(d).catch(() => [])).sort().reverse().slice(0, 30)) { const files: string[] = []; const walk = async (x: string) => { for (const e of await fs.readdir(x, { withFileTypes: true })) e.isDirectory() ? await walk(path.join(x, e.name)) : files.push(path.relative(path.join(d, s), path.join(x, e.name)).replace(/\\/g, '/')); }; await walk(path.join(d, s)); out.push({ stamp: s, files }); }
  return out;
}
export async function restore(project: string, stamp: string, rel: string) {
  if (!/^\d+$/.test(stamp)) throw new Error('Bad backup id.'); const src = path.join(BK(), safeName(project), stamp, rel); const cur = await fs.readFile(src, 'utf8');
  await writeProjectFile(project, rel, cur); return true;   // restoring also backs up the current version, so rollback is itself undoable
}
// ---- diff (line based, LCS) ----
export function lineDiff(a: string, b: string) {
  const A = a.split('\n'), B = b.split('\n'); if (A.length * B.length > 4_000_000) return [{ t: '~', s: `(file too large to diff: ${A.length} -> ${B.length} lines)` }];
  const dp = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: { t: string; s: string }[] = []; let i = 0, j = 0;
  while (i < A.length && j < B.length) { if (A[i] === B[j]) { out.push({ t: ' ', s: A[i] }); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: '-', s: A[i++] }); else out.push({ t: '+', s: B[j++] }); }
  while (i < A.length) out.push({ t: '-', s: A[i++] }); while (j < B.length) out.push({ t: '+', s: B[j++] });
  // keep only changed lines with 2 lines of context
  const keep = new Set<number>(); out.forEach((l, k) => { if (l.t !== ' ') for (let x = k - 2; x <= k + 2; x++) keep.add(x); });
  return out.filter((_, k) => keep.has(k));
}
// ---- guarded command runner ----
const ALLOWED = new Set(['npm', 'npx', 'node', 'python', 'py', 'pip', 'git']);
const FORBIDDEN_ARG = /[;&|<>`$^%\n\r]|\.\.[/\\]|(^|\s)(rm|del|erase|rmdir|rd|format|shutdown|reg|taskkill|powershell|pwsh|cmd|curl|wget|iex|sudo|chmod|icacls|net|schtasks)(\s|$)/i;
const READONLY_GIT = /^git (status|diff|log|branch|show|rev-parse)\b/;
export function checkCommand(cmd: string, approved: boolean) {
  const c = String(cmd || '').trim(); if (!c || c.length > 300) throw new Error('Empty or too long command.');
  if (FORBIDDEN_ARG.test(c)) throw new Error('Blocked: this command contains shell operators or a destructive/system program. Run it yourself outside ZENO if you really need it.');
  const bin = c.split(/\s+/)[0]; if (!ALLOWED.has(bin)) throw new Error(`Blocked: "${bin}" is not allowed. Allowed: ${[...ALLOWED].join(', ')}.`);
  if (/^git (reset --hard|clean|push|checkout -f|rm)\b/.test(c)) throw new Error('Blocked: destructive or publishing git command.');
  if (!approved && !READONLY_GIT.test(c)) throw new Error('APPROVAL_REQUIRED');
  return c.split(/\s+/);
}
export function runCommand(project: string, cmd: string, approved: boolean, timeoutMs = 120000): Promise<{ code: number | null; out: string }> {
  const [bin, ...args] = checkCommand(cmd, approved); const cwd = projDir(project);
  return new Promise(async resolve => {
    await fs.mkdir(cwd, { recursive: true }); let out = '';
    const win = process.platform === 'win32'; const p = spawn(win && /^(npm|npx)$/.test(bin) ? bin + '.cmd' : bin, args, { cwd, shell: win && /^(npm|npx)$/.test(bin), env: { ...process.env, CI: '1' } });
    const add = (d: Buffer) => { out = (out + d.toString()).slice(-20000); }; p.stdout.on('data', add); p.stderr.on('data', add);
    const t = setTimeout(() => { try { p.kill(); } catch {} out += '\n[stopped: 2 minute limit]'; }, timeoutMs);
    p.on('error', e => { clearTimeout(t); resolve({ code: -1, out: `Could not start "${bin}": ${e.message}\n${out}` }); }); p.on('close', code => { clearTimeout(t); resolve({ code, out }); });
  });
}
export async function git(project: string, action: string, message = '') {
  const d = projDir(project); await fs.mkdir(d, { recursive: true });
  const cfg = ['-c', 'user.name=ZENO', '-c', 'user.email=zeno@local'];
  const g = (args: string[]) => new Promise<string>(r => { const p = spawn('git', [...cfg, ...args], { cwd: d }); let o = ''; p.stdout.on('data', x => o += x); p.stderr.on('data', x => o += x); p.on('error', e => r('git is not installed: ' + e.message)); p.on('close', () => r(o.slice(-15000))); });
  if (action === 'init') return g(['init']); if (action === 'status') return g(['status', '--short', '--branch']); if (action === 'diff') return g(['diff', '--stat', '--patch']); if (action === 'log') return g(['log', '--oneline', '-n', '20']);
  if (action === 'commit') { await g(['add', '-A']); return g(['commit', '-m', String(message || 'ZENO checkpoint').slice(0, 120)]); }
  throw new Error('Unknown git action.');
}
export function bundlePreview(files: { path: string; content: string }[]) {   // inline local css/js into one html so it can run in a sandboxed iframe
  const by = new Map(files.map(f => [f.path.replace(/^\.?\//, ''), f.content])); let html = by.get('index.html') || by.get('public/index.html') || '';
  if (!html) return ''; html = html.replace(/<link[^>]+href=["'](?!https?:)([^"']+\.css)["'][^>]*>/gi, (m, h) => by.has(h.replace(/^\.?\//, '')) ? `<style>${by.get(h.replace(/^\.?\//, ''))}</style>` : m);
  return html.replace(/<script([^>]*)src=["'](?!https?:)([^"']+\.js)["']([^>]*)><\/script>/gi, (m, a, h, b) => by.has(h.replace(/^\.?\//, '')) ? `<script${a}${b}>${by.get(h.replace(/^\.?\//, ''))}</script>` : m);
}
