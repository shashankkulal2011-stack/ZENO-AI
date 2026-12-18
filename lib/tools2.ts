// Extra capabilities: safe file downloads, allow-listed tool installs, Chess.com stats (read-only), GitHub repos.
import { promises as fs } from 'fs'; import path from 'path'; import { execFile } from 'child_process';
import { safeFetchBuffer } from './netsafe'; import { dataPath } from './data-dir';
export async function downloadFile(url: string, name?: string) {
  const u = new URL(url); const base = (name || path.basename(u.pathname) || 'download').replace(/[^\w.-]/g, '_').slice(0, 80);
  if (/\.(exe|msi|bat|cmd|ps1|vbs|scr|js|jar|com|lnk)$/i.test(base)) throw new Error('Program files are not downloaded this way. To install software use install_tool.');
  const buf = await safeFetchBuffer(url, 200 * 1048576, 10 * 60000).catch(e => { throw new Error(e.message === 'Too large' ? 'File is larger than 200 MB.' : e.message); });
  const dir = dataPath('downloads'); await fs.mkdir(dir, { recursive: true }); const file = path.join(dir, base);
  await fs.writeFile(file, buf); return { file, sizeMB: +(buf.length / 1048576).toFixed(2) };
}
const PKG: Record<string, string> = { ffmpeg: 'Gyan.FFmpeg', git: 'Git.Git', python: 'Python.Python.3.12', vlc: 'VideoLAN.VLC', '7zip': '7zip.7zip', 'yt-dlp': 'yt-dlp.yt-dlp', stockfish: 'OfficialStockfish.Stockfish', nodejs: 'OpenJS.NodeJS.LTS' };
export const installTool = (name: string) => new Promise<string>((res, rej) => {
  const id = PKG[String(name).toLowerCase()]; if (!id) return rej(new Error('Allowed tools: ' + Object.keys(PKG).join(', ')));
  execFile('winget', ['install', '--id', id, '-e', '--accept-source-agreements', '--accept-package-agreements'], { timeout: 600000, maxBuffer: 1e7 },
    (e, out, err) => e ? rej(new Error(String(err || out || e.message).slice(-400))) : res(String(out).slice(-300) + '\nInstalled. Restart Zeno so it can find the new tool.'));
});
export async function chessStats(user: string) {
  if (!/^[\w-]{3,25}$/.test(user)) throw new Error('Bad Chess.com username.');
  const r = await fetch(`https://api.chess.com/pub/player/${user.toLowerCase()}/stats`, { headers: { 'User-Agent': 'Zeno personal assistant' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`Chess.com ${r.status}: user not found or API busy.`); const j = await r.json();
  const pick = (k: string) => j[k] ? { rating: j[k].last?.rating, best: j[k].best?.rating, record: j[k].record } : undefined;
  return { blitz: pick('chess_blitz'), rapid: pick('chess_rapid'), bullet: pick('chess_bullet'), tacticsBest: j.tactics?.highest?.rating };
}
async function GH(u: string) {
  const h: any = { Accept: 'application/vnd.github+json', 'User-Agent': 'Zeno' }; if (process.env.GITHUB_TOKEN) h.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  const r = await fetch(u, { headers: h, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(`GitHub ${r.status}`); return r.json();
}
export const githubSearch = async (q: string) => (await GH(`https://api.github.com/search/repositories?q=${encodeURIComponent(q.slice(0, 100))}&sort=stars&per_page=5`)).items.map((x: any) => ({ repo: x.full_name, stars: x.stargazers_count, about: x.description, updated: x.pushed_at?.slice(0, 10) }));
export async function githubRead(repo: string, p = '') {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || p.includes('..')) throw new Error('Use repo like owner/name and a normal path.');
  const j = await GH(`https://api.github.com/repos/${repo}/contents/${p.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/')}`);
  return Array.isArray(j) ? j.slice(0, 80).map((f: any) => `${f.type}: ${f.path}`) : Buffer.from(j.content || '', 'base64').toString('utf8').slice(0, 12000);
}
