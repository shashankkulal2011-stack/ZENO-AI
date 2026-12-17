// Studio tools: yt-dlp (with rights confirmation), FFmpeg trim/merge/convert/thumbnail, hardware check, ComfyUI/n8n links.
import { promises as fs } from 'fs'; import path from 'path'; import { execFile } from 'child_process';
import { run, FF, FP, DATA, hasFfmpeg } from './media'; import { assertPublicHost } from './netsafe'; import { repoEnabled } from './repos'; import { token } from './google';
const DIRS = ['videos', 'downloads', 'assets', 'thumbnails'];
const inData = (f: string) => { const a = path.resolve(String(f)); if (!DIRS.some(d => a.startsWith(path.join(DATA, d) + path.sep))) throw new Error('File must be inside Zeno\'s .data folders.'); return a; };
const TIME = /^(\d+(\.\d+)?|\d\d:\d\d:\d\d(\.\d+)?)$/;
async function out(prefix: string, name: string) { const d = path.join(DATA, prefix, String(Date.now())); await fs.mkdir(d, { recursive: true }); return path.join(d, name); }
async function check(f: string) { const s = await fs.stat(f).catch(() => null); if (!s || s.size < 1000) throw new Error('FFmpeg did not create a valid file.'); return { file: f, sizeMB: +(s.size / 1048576).toFixed(1) }; }
const needFF = async () => { if (!(await hasFfmpeg())) throw new Error('FFmpeg is not installed. Use install_tool with name ffmpeg.'); };

export async function downloadVideo(a: any) {
  if (!(await repoEnabled('ytdlp'))) throw new Error('yt-dlp is switched off in the Repository Manager.');
  if (a.rightsConfirmed !== true) throw new Error('Ask the user to confirm they own this content or have permission, then pass rightsConfirmed: true.');
  await assertPublicHost(String(a.url)); const dir = path.join(DATA, 'downloads'); await fs.mkdir(dir, { recursive: true });
  const o = await run('yt-dlp', ['--no-playlist', '--no-warnings', '-f', 'bv*[height<=1080]+ba/b', '--merge-output-format', 'mp4', '-o', path.join(dir, '%(title).80s.%(ext)s'), '--', String(a.url)], 15 * 60000).catch(e => { throw new Error(/ENOENT/.test(e.message) ? 'yt-dlp is not installed. Use install_tool with name yt-dlp.' : e.message); });
  return 'Downloaded into .data\\downloads. ' + o.slice(-200);
}
export async function trimVideo(a: any) {
  await needFF(); const f = inData(a.file); if (!TIME.test(String(a.start)) || !TIME.test(String(a.end))) throw new Error('Times look like 12.5 or 00:01:30.');
  const o = await out('videos', 'trim.mp4'); await run(FF(), ['-y', '-ss', String(a.start), '-to', String(a.end), '-i', f, '-c', 'copy', o], 10 * 60000); return check(o);
}
export async function mergeVideos(a: any) {
  await needFF(); const fs_ = (a.files || []).map(inData); if (fs_.length < 2 || fs_.length > 20) throw new Error('Give 2-20 video files.');
  const o = await out('videos', 'merged.mp4'); const list = path.join(path.dirname(o), 'list.txt'); await fs.writeFile(list, fs_.map((f: string) => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'));
  await run(FF(), ['-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', o], 10 * 60000); return check(o);
}
export async function convertVideo(a: any) {
  await needFF(); const f = inData(a.file); const p = String(a.preset); const o = await out('videos', `${p}.mp4`);
  const vf: Record<string, string[]> = { vertical: ['-vf', 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920'], landscape: ['-vf', 'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2'], compress: ['-crf', '28'] };
  if (!vf[p]) throw new Error('preset must be vertical, landscape or compress'); await run(FF(), ['-y', '-i', f, ...vf[p], '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', o], 15 * 60000); return check(o);
}
export async function makeThumbnail(a: any) {
  await needFF(); const img = inData(a.image); const text = String(a.text || '').slice(0, 60); if (!text) throw new Error('Thumbnail text is required.');
  const o = await out('thumbnails', 'thumb.jpg'); const dir = path.dirname(o); await fs.writeFile(path.join(dir, 't.txt'), text.replace(/(.{1,22})(\s|$)/g, '$1\n').trim());
  const vf = "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,drawbox=y=ih-300:w=iw:h=300:color=black@0.55:t=fill,drawtext=fontfile='C\\:/Windows/Fonts/segoeuib.ttf':textfile=t.txt:fontcolor=white:fontsize=84:borderw=5:bordercolor=black:x=(w-text_w)/2:y=h-280+(260-text_h)/2";
  await run(FF(), ['-y', '-i', img, '-vf', vf, '-frames:v', '1', '-q:v', '2', 'thumb.jpg'], 60000, dir); return check(o);
}
export async function setThumbnail(a: any) {
  const f = path.resolve(String(a.file)); if (!f.startsWith(path.join(DATA, 'thumbnails') + path.sep)) throw new Error('Use a thumbnail made by make_thumbnail.'); if (!/^[\w-]{6,20}$/.test(String(a.videoId))) throw new Error('Bad video id.');
  const r = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${a.videoId}`, { method: 'POST', headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'image/jpeg' }, body: (await fs.readFile(f)) as any, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('Thumbnail upload failed: ' + (await r.text()).slice(0, 200)); return 'Thumbnail set.';
}
export const hardwareInfo = () => new Promise<any>(res => { const os = require('os'); execFile('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name'], { timeout: 15000 }, (e, o) =>
  res({ cpu: os.cpus()[0]?.model, cores: os.cpus().length, ramGB: +(os.totalmem() / 1073741824).toFixed(1), gpu: e ? 'unknown' : String(o).trim().split('\n').map(x => x.trim()).filter(Boolean), note: 'Local AI image generation (ComfyUI) generally needs a dedicated GPU with several GB of VRAM.' })); });
export async function comfyStatus() { const u = (process.env.COMFY_URL || 'http://127.0.0.1:8188') + '/system_stats'; const r = await fetch(u, { signal: AbortSignal.timeout(3000) }).catch(() => null); return r?.ok ? await r.json() : { running: false, note: 'ComfyUI is not running at ' + u }; }
export async function n8nWebhook(a: any) {
  const p = String(a.path); if (!/^[\w/-]{1,100}$/.test(p)) throw new Error('Bad webhook path.'); const base = (process.env.N8N_URL || 'http://127.0.0.1:5678').replace(/\/$/, ''); if (!/^https?:\/\//.test(base)) throw new Error('N8N_URL must start with http(s)://');
  const r = await fetch(`${base}/webhook/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a.data ?? {}).slice(0, 10000), signal: AbortSignal.timeout(30000) }); return `n8n answered ${r.status}: ${(await r.text()).slice(0, 200)}`;
}

export async function qualityCheck(a: any) {
  await needFF(); const f = inData(a.file), j = JSON.parse(await run(FP(), ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', f], 30000));
  const v = j.streams?.find((s: any) => s.codec_type === 'video'), au = j.streams?.find((s: any) => s.codec_type === 'audio'), dur = parseFloat(j.format?.duration) || 0, size = +j.format?.size || 0, vertical = !!a.vertical, checks: any[] = [];
  const add = (name: string, ok: boolean, detail = '') => checks.push({ name, ok, detail });
  add('file larger than 100 KB', size > 102400, `${Math.round(size / 1024)} KB`); add('has video', !!v); add('has audio narration', !!au);
  add(vertical ? 'vertical 1080x1920' : 'landscape 1920x1080', !!v && (vertical ? v.width === 1080 && v.height === 1920 : v.width === 1920 && v.height === 1080), `${v?.width}x${v?.height}`);
  add(vertical ? 'Short length 5-180 s' : 'length 60 s - 20 min', vertical ? dur >= 5 && dur <= 180 : dur >= 60 && dur <= 1200, `${Math.round(dur)} s`);
  const cred = await fs.readFile(path.join(path.dirname(f), 'credits.txt'), 'utf8').catch(() => null); add('credits file present', cred !== null, cred === null ? 'credits.txt missing' : `${cred.split('\n').filter(Boolean).length} line(s)`);
  return { pass: checks.every(c => c.ok), checks, note: 'Checks technical quality and the media-license records. It cannot judge factual accuracy or guarantee copyright safety: review the video yourself before publishing.' };
}

export async function stockfishAnalyze(fen: string): Promise<string> {
  return new Promise((res, rej) => {
    const p = execFile('stockfish', [], { timeout: 8000 }, (e, out) => { if (e) return rej(new Error('Stockfish is not installed. Use install_tool with name stockfish.')); const best = out.match(/bestmove (\S+)/)?.[1], score = [...out.matchAll(/score (cp|mate) (-?\d+)/g)].pop();
      res(JSON.stringify({ bestMove: best || 'unknown', evaluation: score ? (score[1] === 'mate' ? `mate in ${score[2]}` : `${(+score[2] / 100).toFixed(2)} pawns`) : 'unknown', note: 'For study only. Never use this during a live, rated game — that violates Chess.com\'s rules.' })); });
    p.stdin?.write(`position fen ${fen}\ngo depth 14\n`); setTimeout(() => p.stdin?.write('quit\n'), 4000);
  });
}
