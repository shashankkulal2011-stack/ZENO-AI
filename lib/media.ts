// Video pipeline: free narration (Piper or Kokoro, no cloud voice), free media (media2.ts), FFmpeg rendering. Files live in .data/ (never in the browser).
import { promises as fs } from 'fs'; import path from 'path';
import { dataPath } from './data-dir'; import { execFile } from 'child_process'; import { mediaStatus, writeCredits } from './media2';
import * as piper from './piper'; import * as kokoro from './kokoro';
const env = (k: string) => process.env[k] || '';
export const DATA = dataPath();
export const FF = () => env('FFMPEG_PATH') || 'ffmpeg';
export const FP = () => env('FFMPEG_PATH') ? path.join(path.dirname(env('FFMPEG_PATH')), 'ffprobe' + path.extname(env('FFMPEG_PATH'))) : 'ffprobe';
export const run = (cmd: string, args: string[], ms = 120000, cwd?: string) => new Promise<string>((res, rej) =>
  execFile(cmd, args, { timeout: ms, maxBuffer: 2e7, cwd }, (e, out, err) => e ? rej(new Error(String(err || e.message).slice(-600))) : res(String(out))));
export const hasFfmpeg = () => run(FF(), ['-version'], 8000).then(() => true).catch(() => false);
const duration = async (f: string) => parseFloat(await run(FP(), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], 30000)) || 0;
export const inside = (f: string, sub: string) => { const a = path.resolve(f); const root = path.resolve(path.join(DATA, sub)); const rel = path.relative(root, a); if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error(`File must be inside .data/${sub}`); return a; };

export async function toolStatus() {
  const ff = await hasFfmpeg(); const piperOn = await piper.installed(); const kokoroOn = await kokoro.installed();
  return { ffmpeg: ff, piper: piperOn, kokoro: kokoroOn, media: mediaStatus(),
    howToFix: [!ff && 'FFmpeg missing: use install_ffmpeg (asks approval) or run "winget install Gyan.FFmpeg" then restart Zeno',
      !piperOn && !kokoroOn && 'No narration voice yet: use install_piper (then install_piper_voice) or npm install to get kokoro-js, then restart Zeno',
      !(env('PIXABAY_API_KEY') || env('UNSPLASH_ACCESS_KEY') || env('PEXELS_API_KEY')) && 'Optional: add a free Pixabay key in Settings > Accounts for more and better media. Wikimedia Commons and Openverse already work without keys.'].filter(Boolean) };
}
export const installFfmpeg = async () => (await run('winget', ['install', '--id', 'Gyan.FFmpeg', '-e', '--accept-source-agreements', '--accept-package-agreements'], 600000)).slice(-300) + '\nDone. Close Zeno and open it again so it can find FFmpeg.';

export async function narrate(text: string, name = 'audio') {
  if (!text || text.length > 4500) throw new Error('Narration text must be 1-4500 characters.');
  const pref = env('PREFERRED_TTS');
  const tryPiper = async () => { if (!(await piper.installed())) throw new Error('no piper'); const vs = await piper.installedVoices(); if (!vs.length) throw new Error('no piper voice downloaded'); const vname = Object.entries(piper.VOICES).find(([, id]) => id === vs[0])?.[0] || Object.keys(piper.VOICES)[0]; return piper.speak(text, vname); };
  const tryKokoro = () => kokoro.speak(text);
  let file: string;
  if (pref === 'kokoro') file = await tryKokoro().catch(() => tryPiper());
  else file = await tryPiper().catch(() => tryKokoro());
  const abs = path.resolve(file); if (!abs.startsWith(path.join(DATA, 'audio') + path.sep)) throw new Error('Narration engine returned an unexpected file.');
  return { file: abs, seconds: await duration(abs) };
}
export async function findAssets(query: string, count = 5, vertical = false) {
  const key = env('PEXELS_API_KEY'); if (!key) throw new Error('PEXELS_API_KEY missing. Get a free key at pexels.com/api');
  const n = Math.min(Math.max(+count || 5, 1), 10);
  const r = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(query.slice(0, 80))}&per_page=${n}&orientation=${vertical ? 'portrait' : 'landscape'}`, { headers: { Authorization: key }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`Pexels ${r.status}`); const j = await r.json();
  await fs.mkdir(path.join(DATA, 'assets'), { recursive: true }); const out = [];
  for (const p of j.photos ?? []) {
    const u = new URL(p.src.large2x || p.src.large); if (!u.hostname.endsWith('pexels.com')) continue;
    const file = path.join(DATA, 'assets', `${p.id}.jpg`); await fs.writeFile(file, Buffer.from(await (await fetch(u, { signal: AbortSignal.timeout(30000) })).arrayBuffer()));
    out.push({ file, credit: `Photo by ${p.photographer} on Pexels` });
  }
  if (!out.length) throw new Error('No images found. Try a different search.'); return out;
}
const ts = (s: number) => { const p = (n: number, l = 2) => String(Math.floor(n)).padStart(l, '0'); return `${p(s / 3600)}:${p(s % 3600 / 60)}:${p(s % 60)},${p((s % 1) * 1000, 3)}`; };
function srt(script: string, total: number) {
  const parts = (script.replace(/\s+/g, ' ').match(/[^.!?।]+[.!?।]?/g) || [script]).map(s => s.trim()).filter(Boolean);
  const chars = parts.reduce((a, p) => a + p.length, 0); let t = 0;
  return parts.map((p, i) => { const s = t; t += total * p.length / chars; return `${i + 1}\n${ts(s)} --> ${ts(t)}\n${p}\n`; }).join('\n');
}
export async function makeVideo(a: { script: string; images: string[]; vertical?: boolean; captions?: boolean; narrate?: boolean }) {
  if (!(await hasFfmpeg())) throw new Error('FFmpeg is not installed. Use install_ffmpeg or see check_tools.');
  if (!Array.isArray(a.images) || !a.images.length || a.images.length > 20) throw new Error('Give 1-20 image files from find_assets.');
  const imgs = a.images.map(i => inside(i, 'assets')); const wantVoice = a.narrate !== false;
  const au = wantVoice ? await narrate(a.script, 'video') : null;
  const words = (a.script.match(/\S+/g) || []).length; const total = au?.seconds || Math.max(8, Math.round(words / 150 * 60));
  const dir = path.join(DATA, 'videos', String(Date.now())); await fs.mkdir(dir, { recursive: true });
  const cap = a.captions !== false; if (cap) await fs.writeFile(path.join(dir, 'captions.srt'), srt(a.script, total));
  const W = a.vertical ? 1080 : 1920, H = a.vertical ? 1920 : 1080, per = (total / imgs.length).toFixed(2); const args = ['-y'];
  imgs.forEach(i => { if (/\.mp4$/i.test(i)) args.push('-stream_loop', '-1', '-t', per, '-i', i); else args.push('-loop', '1', '-t', per, '-i', i); });
  if (au) args.push('-i', au.file);
  const fg = imgs.map((_, i) => `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=30[v${i}]`).join(';') + ';' + imgs.map((_, i) => `[v${i}]`).join('') + `concat=n=${imgs.length}:v=1:a=0[cv]` +
    (cap ? `;[cv]subtitles=captions.srt:fontsdir=C\\\\:/Windows/Fonts:force_style='FontName=Nirmala UI,FontSize=${a.vertical ? 14 : 20},Outline=2,Alignment=2,MarginV=${a.vertical ? 160 : 40}'[v]` : ';[cv]null[v]');
  args.push('-filter_complex', fg, '-map', '[v]'); if (au) args.push('-map', `${imgs.length}:a`, '-c:a', 'aac', '-shortest');
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', 'video.mp4');
  await run(FF(), args, 15 * 60000, dir);
  const file = path.join(dir, 'video.mp4'); const st = await fs.stat(file).catch(() => null);
  if (!st || st.size < 10000) throw new Error('Rendering failed: no valid video file was created.');
  const credits = await writeCredits(imgs, dir);
  return { file, credits, creditsFile: path.join(dir, 'credits.txt'), seconds: Math.round(await duration(file)), sizeMB: +(st.size / 1048576).toFixed(1), format: `${W}x${H}`,
    note: `${wantVoice ? 'Narrated.' : 'Silent — no voice track, length estimated from script length.'} ${cap ? 'Captions are burned in; timing is estimated from sentence length.' : 'No captions.'}` };
}
