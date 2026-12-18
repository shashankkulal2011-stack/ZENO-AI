// AI image generation: Gemini (image-capable model) or OpenAI GPT Image, whichever is configured. No text-to-video generator is wired (see README).
import { promises as fs } from 'fs'; import path from 'path';
import { dataPath } from './data-dir';
const env = (k: string) => process.env[k] || '';
async function save(buf: Buffer, ext: string) { const dir = dataPath('generated'); await fs.mkdir(dir, { recursive: true }); const file = path.join(dir, `${Date.now()}.${ext}`); await fs.writeFile(file, buf); return file; }
export async function generateImage(prompt: string, vertical = false) {
  const p = String(prompt || '').slice(0, 900); if (!p) throw new Error('Describe the image you want.');
  if (env('COMFY_URL') && env('ZENO_IMAGE_BACKEND') !== 'cloud') { const { comfyTxt2Img } = await import('./comfy'); try { return await comfyTxt2Img(p, { vertical }); } catch (e: any) { if (!env('GEMINI_API_KEY') && !env('OPENAI_API_KEY')) throw e; } }  // your own ComfyUI machine first, cloud as fallback
  if (env('GEMINI_API_KEY')) {
    const model = env('GEMINI_IMAGE_MODEL') || 'gemini-2.5-flash-image';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env('GEMINI_API_KEY') },
      body: JSON.stringify({ contents: [{ parts: [{ text: p }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } }), signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error(`Gemini image generation failed (${r.status}): ${(await r.text()).slice(0, 200)}`);
    const j = await r.json(); const part = j.candidates?.[0]?.content?.parts?.find((x: any) => x.inlineData); if (!part) throw new Error('Gemini did not return an image. Try rewording the prompt.');
    return { file: await save(Buffer.from(part.inlineData.data, 'base64'), 'png'), provider: 'gemini', model };
  }
  if (env('OPENAI_API_KEY')) {
    const model = env('OPENAI_IMAGE_MODEL') || 'gpt-image-2.5-flare';
    const r = await fetch('https://api.openai.com/v1/images/generations', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env('OPENAI_API_KEY')}` },
      body: JSON.stringify({ model, prompt: p, size: vertical ? '1024x1536' : '1536x1024' }), signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error(`OpenAI image generation failed (${r.status}): ${(await r.text()).slice(0, 200)}`);
    const j = await r.json(); const b64 = j.data?.[0]?.b64_json; if (!b64) throw new Error('OpenAI did not return an image.');
    return { file: await save(Buffer.from(b64, 'base64'), 'png'), provider: 'openai', model };
  }
  throw new Error('No image-capable key set. Add a Gemini or OpenAI key in Settings > AI brain.');
}
export async function describeImage(file: string): Promise<string> {
  const key = process.env.GEMINI_API_KEY; if (!key) return '(no description: add a Gemini key in Settings to let Zeno read images)';
  const buf = await fs.readFile(file); const mime = /\.png$/i.test(file) ? 'image/png' : 'image/jpeg';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ parts: [{ text: 'Describe this image factually in 2-3 sentences for someone who cannot see it.' }, { inline_data: { mime_type: mime, data: buf.toString('base64') } }] }] }), signal: AbortSignal.timeout(30000) }).catch(() => null);
  if (!r?.ok) return '(could not describe the image)'; const j = await r.json(); return (j.candidates?.[0]?.content?.parts?.map((x: any) => x.text).join('') || '').trim() || '(no description returned)';
}
