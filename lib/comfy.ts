// Bridge to YOUR ComfyUI machine (another PC, Colab tunnel or rented GPU). ZENO itself never runs heavy diffusion/video models on this laptop.
// Text-to-image / image-to-image use built-in standard workflows. Video (Wan 2.1, LTX-Video, HunyuanVideo, CogVideoX, FramePack, AnimateDiff ...) uses YOUR workflow:
// in ComfyUI choose "Save (API Format)", paste it in ZENO (Video Studio) and use the placeholders {{prompt}} {{image}} {{seed}} {{width}} {{height}} {{frames}} inside it.
import { promises as fs } from 'fs'; import path from 'path'; import { run, FF } from './media';
const env = (k: string) => process.env[k] || '';
export const configured = () => /^https?:\/\//.test(env('COMFY_URL').trim());
const base = () => { const u = env('COMFY_URL').trim().replace(/\/+$/, ''); if (!/^https?:\/\//.test(u)) throw new Error('Set your ComfyUI address (COMFY_URL) in Settings → ComfyUI, e.g. http://192.168.1.20:8188'); return u; };
const GEN = () => path.join(process.cwd(), '.data', 'assets', 'gen'); const TPL = () => path.join(process.cwd(), '.data', 'comfy');
export async function status() {
  if (!configured()) return { ok: false, error: 'COMFY_URL not set' };
  try {
    const r = await fetch(base() + '/system_stats', { signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); let checkpoints: string[] = [];
    try { const o = await (await fetch(base() + '/object_info/CheckpointLoaderSimple', { signal: AbortSignal.timeout(6000) })).json(); checkpoints = o.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0] || []; } catch {}
    const d = j.devices?.[0]; return { ok: true, device: d?.name, vramGB: d?.vram_total ? +(d.vram_total / 1073741824).toFixed(1) : undefined, checkpoints };
  } catch (e: any) { return { ok: false, error: 'Cannot reach ComfyUI: ' + e.message }; }
}
const ckptName = async () => { const want = env('COMFY_CHECKPOINT'); if (want) return want; const s: any = await status(); if (!s.ok) throw new Error(s.error); if (!s.checkpoints?.length) throw new Error('ComfyUI has no checkpoint models installed.'); return s.checkpoints[0]; };
export function txt2imgWorkflow(o: { prompt: string; negative?: string; ckpt: string; w: number; h: number; seed: number; steps?: number; imageName?: string; denoise?: number }) {
  const wf: any = {
    '3': { class_type: 'KSampler', inputs: { seed: o.seed, steps: o.steps || 22, cfg: 7, sampler_name: 'euler', scheduler: 'normal', denoise: o.imageName ? (o.denoise ?? 0.6) : 1, model: ['4', 0], positive: ['6', 0], negative: ['7', 0], latent_image: [o.imageName ? '11' : '5', 0] } },
    '4': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: o.ckpt } },
    '6': { class_type: 'CLIPTextEncode', inputs: { text: o.prompt, clip: ['4', 1] } },
    '7': { class_type: 'CLIPTextEncode', inputs: { text: o.negative || 'blurry, low quality, deformed, extra fingers, watermark, text', clip: ['4', 1] } },
    '8': { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['4', 2] } }, '9': { class_type: 'SaveImage', inputs: { filename_prefix: 'zeno', images: ['8', 0] } } };
  if (o.imageName) { wf['10'] = { class_type: 'LoadImage', inputs: { image: o.imageName } }; wf['11'] = { class_type: 'VAEEncode', inputs: { pixels: ['10', 0], vae: ['4', 2] } }; }
  else wf['5'] = { class_type: 'EmptyLatentImage', inputs: { width: o.w, height: o.h, batch_size: 1 } };
  return wf;
}
export function fill(node: any, vars: Record<string, string | number>): any {   // replaces "{{x}}" placeholders; a value that is exactly a number token stays a number
  if (typeof node === 'string') { const m = node.match(/^\{\{(\w+)\}\}$/); if (m && m[1] in vars) return vars[m[1]]; return node.replace(/\{\{(\w+)\}\}/g, (a, k) => k in vars ? String(vars[k]) : a); }
  if (Array.isArray(node)) return node.map(x => fill(x, vars)); if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, fill(v, vars)])); return node;
}
export async function uploadImage(file: string): Promise<string> {
  const fd = new FormData(); fd.append('image', new Blob([await fs.readFile(file)]), path.basename(file)); fd.append('overwrite', 'true');
  const r = await fetch(base() + '/upload/image', { method: 'POST', body: fd, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error('ComfyUI upload failed: HTTP ' + r.status); const j = await r.json(); return j.subfolder ? `${j.subfolder}/${j.name}` : j.name;
}
export async function runWorkflow(wf: any, signal?: AbortSignal, timeoutMs = 25 * 60000): Promise<{ file: string; kind: 'image' | 'video' }[]> {
  const r = await fetch(base() + '/prompt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: wf, client_id: 'zeno' }), signal: signal || AbortSignal.timeout(30000) }); const j: any = await r.json().catch(() => ({}));
  if (!r.ok || !j.prompt_id) throw new Error('ComfyUI rejected the workflow: ' + JSON.stringify(j.node_errors || j.error || j).slice(0, 400));
  const end = Date.now() + timeoutMs; let outs: any = null;
  while (Date.now() < end) { if (signal?.aborted) { fetch(base() + '/interrupt', { method: 'POST' }).catch(() => {}); throw new Error('Stopped.'); }
    await new Promise(r => setTimeout(r, 1500)); const h = await (await fetch(`${base()}/history/${j.prompt_id}`)).json().catch(() => ({})); const e = h[j.prompt_id];
    if (e?.status?.status_str === 'error') throw new Error('ComfyUI failed: ' + JSON.stringify(e.status.messages?.slice(-1)).slice(0, 300)); if (e?.outputs && Object.keys(e.outputs).length) { outs = e.outputs; break; } }
  if (!outs) throw new Error('ComfyUI timed out.'); await fs.mkdir(GEN(), { recursive: true }); const files: { file: string; kind: 'image' | 'video' }[] = [];
  for (const o of Object.values<any>(outs)) for (const it of [...(o.images || []), ...(o.gifs || []), ...(o.videos || [])]) {
    if (it.type === 'temp') continue; const ext = path.extname(it.filename).toLowerCase(); const q = new URLSearchParams({ filename: it.filename, subfolder: it.subfolder || '', type: it.type || 'output' });
    const buf = Buffer.from(await (await fetch(`${base()}/view?${q}`)).arrayBuffer()); let out = path.join(GEN(), `${Date.now()}-${files.length}${ext}`); await fs.writeFile(out, buf);
    let kind: 'image' | 'video' = /\.(png|jpg|jpeg|webp)$/.test(ext) && !it.animated ? 'image' : 'video';
    if (kind === 'video' && ext !== '.mp4') { const mp4 = out.replace(/\.\w+$/, '.mp4'); try { await run(FF(), ['-y', '-i', out, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], 300000); out = mp4; } catch { /* keep original */ } }
    files.push({ file: out, kind }); }
  if (!files.length) throw new Error('The workflow finished but produced no image/video output.'); return files;
}
const size = (vertical?: boolean) => { const w = +env('COMFY_WIDTH') || 1024, h = +env('COMFY_HEIGHT') || 576; return vertical ? { w: h, h: w } : { w, h }; };
export async function comfyTxt2Img(prompt: string, o: { vertical?: boolean; seed?: number; negative?: string; imageFile?: string; denoise?: number; signal?: AbortSignal } = {}) {
  const ckpt = await ckptName(), { w, h } = size(o.vertical); const imageName = o.imageFile ? await uploadImage(o.imageFile) : undefined;
  const [res] = await runWorkflow(txt2imgWorkflow({ prompt, negative: o.negative, ckpt, w, h, seed: o.seed ?? Math.floor(Math.random() * 1e9), imageName, denoise: o.denoise }), o.signal);
  return { file: res.file, provider: 'comfyui', model: ckpt };
}
export async function listTemplates() { await fs.mkdir(TPL(), { recursive: true }); return (await fs.readdir(TPL())).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)); }
export async function saveTemplate(name: string, json: string) { const n = name.replace(/[^a-z0-9_-]/gi, '').slice(0, 30); if (!n) throw new Error('Bad template name.'); const o = JSON.parse(json); if (typeof o !== 'object' || !Object.values(o).some((v: any) => v?.class_type)) throw new Error('This is not an API-format ComfyUI workflow. In ComfyUI use "Save (API Format)".'); await fs.mkdir(TPL(), { recursive: true }); await fs.writeFile(path.join(TPL(), n + '.json'), json); return n; }
export async function runTemplate(name: string, vars: Record<string, string | number>, imageFile?: string, signal?: AbortSignal) {
  const raw = await fs.readFile(path.join(TPL(), name.replace(/[^a-z0-9_-]/gi, '') + '.json'), 'utf8').catch(() => { throw new Error(`Template "${name}" not found. Paste your API-format workflow in Video Studio first.`); });
  const v = { ...vars }; if (imageFile) v.image = await uploadImage(imageFile); return runWorkflow(fill(JSON.parse(raw), v), signal);
}
