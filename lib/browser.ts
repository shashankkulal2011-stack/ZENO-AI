// Real browser automation via Playwright (Chromium), and opening local apps/files/URLs with the OS. Every click/open needs user approval.
import path from 'path'; import { execFile } from 'child_process'; import { promises as fs } from 'fs'; import { dataPath } from './data-dir';
let chromium: any = null, browser: any = null, page: any = null;
async function lib() { if (!chromium) { try { chromium = require('playwright').chromium; } catch { throw new Error('Playwright is not installed. Run "npm install" then "npx playwright install chromium" in the zeno folder, and restart Zeno.'); } } return chromium; }
async function pg() { await lib(); if (!browser || !browser.isConnected()) { browser = await chromium.launch({ headless: false }); page = await browser.newPage({ viewport: { width: 1280, height: 800 } }); } return page; }
export async function browserOpen(url: string) {
  const u = new URL(url); if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('Only http(s) links.');
  const p = await pg(); await p.goto(u.toString(), { timeout: 30000, waitUntil: 'domcontentloaded' }); return `Opened ${p.url()} — ${await p.title()}`;
}
export async function browserSearch(q: string) { return browserOpen('https://www.google.com/search?q=' + encodeURIComponent(String(q).slice(0, 200))); }
export async function browserClick(text: string) {
  const p = await pg(); const t = String(text).slice(0, 80); const loc = p.getByText(t, { exact: false }).first();
  await loc.waitFor({ timeout: 8000 }); await loc.click({ timeout: 8000 }); await p.waitForTimeout(600); return `Clicked "${t}". Now on ${p.url()} — ${await p.title()}`;
}
export async function browserType(text: string) { const p = await pg(); await p.keyboard.type(String(text).slice(0, 200)); return 'Typed.'; }
export async function browserScreenshot() {
  const p = await pg(); const dir = dataPath('screens'); await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, `${Date.now()}.jpg`); await p.screenshot({ path: file, type: 'jpeg', quality: 70 }); return { file, url: p.url(), title: await p.title() };
}
export const browserClose = async () => { if (browser) { await browser.close().catch(() => {}); browser = null; page = null; } return 'Browser closed.'; };

const APPS: Record<string, string> = { notepad: 'notepad.exe', calculator: 'calc.exe', 'file explorer': 'explorer.exe', paint: 'mspaint.exe', chrome: 'chrome', edge: 'msedge', firefox: 'firefox', spotify: 'spotify', 'youtube studio': 'https://studio.youtube.com' };
export function openApp(name: string): Promise<string> {
  return new Promise((res, rej) => {
    const key = String(name).toLowerCase().trim(); const target = APPS[key] || (/^https?:\/\//.test(name) ? name : null);
    if (!target) return rej(new Error(`I only open a known list of apps (${Object.keys(APPS).join(', ')}) or a web address starting with https://. "${name}" is not one of those.`));
    execFile('cmd', ['/c', 'start', '""', target], { timeout: 10000 }, e => e ? rej(new Error('Could not open it: ' + e.message)) : res(`Opened ${name}.`));
  });
}
export function playFile(file: string): Promise<string> {
  const abs = path.resolve(String(file)); const root = path.resolve(dataPath()); const rel = path.relative(root, abs);
  if (!rel || rel.startsWith('..' + path.sep) || rel === '..' || path.isAbsolute(rel)) return Promise.reject(new Error("For safety I can only open Zeno's own files this way (videos it made, images it found)."));
  return new Promise((res, rej) => execFile('cmd', ['/c', 'start', '""', abs], { timeout: 10000 }, e => e ? rej(new Error(e.message)) : res('Opened ' + path.basename(abs))));
}
