// Windows computer control. OFF by default (Settings → ZENO_COMPUTER_CONTROL). Every action needs your approval. No delete / send / purchase / security actions exist here at all.
import { promises as fs } from 'fs'; import path from 'path'; import os from 'os'; import { execFile } from 'child_process';
import { dataPath } from './data-dir';
const DATA = () => dataPath();
export const enabled = () => process.env.ZENO_COMPUTER_CONTROL === '1';
let stopFlag = false; export const requestStop = () => { stopFlag = true; };
const APPS: Record<string, string> = { notepad: 'notepad', calculator: 'calc', calc: 'calc', paint: 'mspaint', explorer: 'explorer', chrome: 'chrome', edge: 'msedge', firefox: 'firefox', vscode: 'code', word: 'winword', excel: 'excel', powerpoint: 'powerpnt', wordpad: 'write', snipping: 'snippingtool' };
const KEYS: Record<string, string> = { enter: '{ENTER}', tab: '{TAB}', esc: '{ESC}', escape: '{ESC}', up: '{UP}', down: '{DOWN}', left: '{LEFT}', right: '{RIGHT}', pagedown: '{PGDN}', pageup: '{PGUP}', home: '{HOME}', end: '{END}', f5: '{F5}', 'ctrl+c': '^c', 'ctrl+v': '^v', 'ctrl+x': '^x', 'ctrl+a': '^a', 'ctrl+z': '^z', 'ctrl+s': '^s', 'ctrl+f': '^f', 'ctrl+t': '^t', 'ctrl+w': '^w', 'ctrl+l': '^l', 'ctrl+tab': '^{TAB}', 'alt+tab': '%{TAB}', 'alt+left': '%{LEFT}' };
export type Action = { action: string; args?: any };
export const ACTIONS = ['open_app', 'open_url', 'type_text', 'key', 'mouse_move', 'click', 'scroll', 'switch_window', 'list_windows', 'screenshot', 'search_files', 'create_folder', 'run_script', 'wait'];
const ROOTS = ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Videos', 'Music'];
const q = (s: string) => `'${String(s).replace(/'/g, "''")}'`; const num = (v: any, lo: number, hi: number) => { const n = Math.round(+v); if (!Number.isFinite(n) || n < lo || n > hi) throw new Error(`Number out of range (${lo}..${hi}).`); return n; };
const PRE = `Add-Type -AssemblyName System.Windows.Forms,System.Drawing,Microsoft.VisualBasic;Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public class UL{[DllImport("user32.dll")]public static extern bool SetCursorPos(int x,int y);[DllImport("user32.dll")]public static extern void mouse_event(int f,int dx,int dy,int d,int e);}';`;
const ps = (script: string, ms = 20000) => new Promise<string>((res, rej) => {
  if (process.platform !== 'win32') return rej(new Error('Computer control only works on Windows.'));
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(PRE + script, 'utf16le').toString('base64')], { timeout: ms, windowsHide: true }, (e, out, err) => e ? rej(new Error(String(err || e.message).slice(0, 300))) : res(String(out).trim()));
});
export function describe(a: Action): string {   // human-readable text for the approval dialog
  const x = a.args || {}; switch (a.action) { case 'open_app': return `Open application: ${x.name}`; case 'open_url': return `Open web page: ${x.url}`; case 'type_text': return `Type text into the focused window: "${String(x.text).slice(0, 120)}"`; case 'key': return `Press key: ${x.keys}`;
    case 'mouse_move': return `Move mouse to ${x.x},${x.y}`; case 'click': return `${x.double ? 'Double-' : ''}${x.button === 'right' ? 'Right-click' : 'Click'} at ${x.x},${x.y}`; case 'scroll': return `Scroll ${+x.amount > 0 ? 'up' : 'down'} ${Math.abs(+x.amount)}`; case 'switch_window': return `Switch to window: ${x.title}`;
    case 'list_windows': return 'List open windows'; case 'screenshot': return 'Take a screenshot'; case 'search_files': return `Search your files for "${x.query}"`; case 'create_folder': return `Create folder ${x.parent}/${x.name}`; case 'run_script': return `Run your approved script "${x.name}"`; case 'wait': return `Wait ${x.seconds}s`; default: return a.action; }
}
export function validate(a: Action) {   // throws if the action is not allowed; used for planning AND execution
  const x = a.args || {}; if (!ACTIONS.includes(a.action)) throw new Error(`Action "${a.action}" is not allowed.`);
  switch (a.action) {
    case 'open_app': if (!APPS[String(x.name).toLowerCase()]) throw new Error(`Allowed apps: ${Object.keys(APPS).join(', ')}.`); break;
    case 'open_url': if (!/^https:\/\/[^\s"'<>`]+$/.test(String(x.url))) throw new Error('Only https:// links can be opened.'); break;
    case 'type_text': if (!String(x.text).length || String(x.text).length > 500) throw new Error('Text must be 1-500 characters.'); break;
    case 'key': if (!KEYS[String(x.keys).toLowerCase()]) throw new Error(`Allowed keys: ${Object.keys(KEYS).join(', ')}.`); break;
    case 'mouse_move': case 'click': num(x.x, 0, 10000); num(x.y, 0, 10000); break; case 'scroll': num(x.amount, -50, 50); break;
    case 'switch_window': if (!String(x.title).trim() || String(x.title).length > 80) throw new Error('Window title required.'); break;
    case 'search_files': if (String(x.query || '').trim().length < 2) throw new Error('Search text too short.'); break;
    case 'create_folder': if (!ROOTS.includes(x.parent) || !/^[\w .-]{1,60}$/.test(String(x.name)) || /^\.+$/.test(String(x.name))) throw new Error('Folder must be inside Desktop/Documents/Downloads/Pictures/Videos/Music with a simple name.'); break;
    case 'run_script': if (!/^[\w-]{1,40}$/.test(String(x.name))) throw new Error('Bad script name.'); break; case 'wait': num(x.seconds, 0, 20); break;
  }
}
async function searchFiles(query: string, folder?: string) {
  const out: string[] = [], end = Date.now() + 8000, ql = query.toLowerCase(); const roots = folder && ROOTS.includes(folder) ? [folder] : ROOTS;
  async function walk(d: string, depth: number) { if (out.length >= 40 || Date.now() > end || depth > 5) return; for (const e of await fs.readdir(d, { withFileTypes: true }).catch(() => [])) { if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'AppData') continue; const p = path.join(d, e.name); if (e.name.toLowerCase().includes(ql)) out.push(p); if (e.isDirectory()) await walk(p, depth + 1); if (out.length >= 40) return; } }
  for (const r of roots) await walk(path.join(os.homedir(), r), 0); return out;
}
export async function scriptText(name: string) { return fs.readFile(path.join(DATA(), 'scripts', name + (await fs.stat(path.join(DATA(), 'scripts', name + '.ps1')).then(() => '.ps1').catch(() => '.bat'))), 'utf8'); }
export async function execute(a: Action): Promise<string> {
  if (!enabled()) throw new Error('Computer control is OFF. Turn it on in Settings → Computer control.'); validate(a); const x = a.args || {};
  switch (a.action) {
    case 'open_app': await ps(`Start-Process ${q(APPS[String(x.name).toLowerCase()])}`); return 'Opened ' + x.name;
    case 'open_url': await ps(`Start-Process ${q(x.url)}`); return 'Opened ' + x.url;
    case 'type_text': { const esc = String(x.text).replace(/[+^%~(){}\[\]]/g, m => `{${m}}`).replace(/\r?\n/g, '{ENTER}'); await ps(`[System.Windows.Forms.SendKeys]::SendWait(${q(esc)})`); return 'Typed text'; }
    case 'key': await ps(`[System.Windows.Forms.SendKeys]::SendWait(${q(KEYS[String(x.keys).toLowerCase()])})`); return 'Pressed ' + x.keys;
    case 'mouse_move': await ps(`[UL]::SetCursorPos(${num(x.x, 0, 10000)},${num(x.y, 0, 10000)})`); return 'Moved mouse';
    case 'click': { const [d, u] = x.button === 'right' ? [8, 16] : [2, 4]; const once = `[UL]::mouse_event(${d},0,0,0,0);[UL]::mouse_event(${u},0,0,0,0);`; await ps(`[UL]::SetCursorPos(${num(x.x, 0, 10000)},${num(x.y, 0, 10000)});Start-Sleep -Milliseconds 80;${once}${x.double ? 'Start-Sleep -Milliseconds 90;' + once : ''}`); return 'Clicked'; }
    case 'scroll': await ps(`[UL]::mouse_event(2048,0,0,${num(x.amount, -50, 50) * 120},0)`); return 'Scrolled';
    case 'switch_window': await ps(`[Microsoft.VisualBasic.Interaction]::AppActivate(${q(x.title)})`); return 'Switched to ' + x.title;
    case 'list_windows': return (await ps(`Get-Process | Where-Object {$_.MainWindowTitle} | ForEach-Object {$_.MainWindowTitle}`)).split(/\r?\n/).slice(0, 40).join('\n');
    case 'screenshot': { const f = await screenshot(); return 'Screenshot saved: ' + f; }
    case 'search_files': { const r = await searchFiles(String(x.query), x.folder); return r.length ? r.join('\n') : 'No matching files.'; }
    case 'create_folder': { const p = path.join(os.homedir(), x.parent, String(x.name)); await fs.mkdir(p, { recursive: true }); return 'Created ' + p; }
    case 'run_script': { const dir = path.join(DATA(), 'scripts'); const f = ['.ps1', '.bat'].map(e => path.join(dir, x.name + e)); let file = ''; for (const c of f) if (await fs.stat(c).then(() => true).catch(() => false)) file = c; if (!file) throw new Error(`Put your script at .data\\scripts\\${x.name}.ps1 (or .bat) first. ZENO only runs scripts you placed there yourself.`);
      return new Promise((res, rej) => execFile(file.endsWith('.ps1') ? 'powershell.exe' : 'cmd.exe', file.endsWith('.ps1') ? ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file] : ['/c', file], { timeout: 60000, windowsHide: true }, (e, o, er) => e ? rej(new Error(String(er || e.message).slice(0, 300))) : res(String(o).slice(0, 2000) || 'Script finished.'))); }
    case 'wait': await new Promise(r => setTimeout(r, num(x.seconds, 0, 20) * 1000)); return 'Waited';
  } return '';
}
export async function screenshot() {
  const dir = path.join(DATA(), 'screens'); await fs.mkdir(dir, { recursive: true }); const f = path.join(dir, `s${Date.now()}.png`);
  await ps(`$b=[System.Windows.Forms.SystemInformation]::PrimaryMonitorSize;$bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height;$g=[System.Drawing.Graphics]::FromImage($bmp);$g.CopyFromScreen(0,0,0,0,$bmp.Size);$bmp.Save(${q(f)},[System.Drawing.Imaging.ImageFormat]::Png)`, 30000); return f;
}
// Run an approved plan step by step: stop button honoured between steps, stop on first error, screenshot at the end so the result can be verified.
export async function runPlan(steps: Action[], describeShot?: (f: string) => Promise<string>) {
  if (!enabled()) throw new Error('Computer control is OFF. Turn it on in Settings → Computer control.'); if (!steps.length || steps.length > 12) throw new Error('A plan has 1-12 steps.'); steps.forEach(validate); stopFlag = false; const log: { step: string; ok: boolean; out: string }[] = [];
  for (const s of steps) { if (stopFlag) { log.push({ step: 'STOP', ok: false, out: 'Stopped by you.' }); break; } try { log.push({ step: describe(s), ok: true, out: await execute(s) }); await new Promise(r => setTimeout(r, 700)); } catch (e: any) { log.push({ step: describe(s), ok: false, out: e.message }); break; } }
  let shot = '', seen = ''; try { shot = await screenshot(); if (describeShot) seen = await describeShot(shot); } catch {} return { log, screenshot: shot, verification: seen };
}
