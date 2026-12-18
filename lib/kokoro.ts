// Kokoro: free, local, offline text-to-speech (Apache-2.0, 82M params, runs on CPU). First use downloads the model (~90-300MB) from Hugging Face.
import { promises as fs } from 'fs'; import path from 'path'; import { dataPath } from './data-dir';
let cached: any = null;
export const VOICES = ['af_bella', 'af_sky', 'af_sarah', 'am_adam', 'am_michael', 'bf_emma', 'bm_george'];
async function load() {
  if (cached) return cached;
  let KokoroTTS: any; try { ({ KokoroTTS } = require('kokoro-js')); } catch { throw new Error('kokoro-js is not installed. Run "npm install" in the zeno folder, then restart Zeno.'); }
  cached = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
  return cached;
}
export async function installed() { try { require.resolve('kokoro-js'); return true; } catch { return false; } }
export async function speak(text: string, voice = 'af_bella') {
  const tts = await load().catch(e => { throw new Error('Kokoro could not load (first run downloads its model and needs internet once): ' + e.message); });
  const audio = await tts.generate(String(text).slice(0, 2000), { voice: VOICES.includes(voice) ? voice : 'af_bella' });
  const dir = dataPath('audio'); await fs.mkdir(dir, { recursive: true }); const file = path.join(dir, `${Date.now()}-kokoro.wav`);
  await audio.save(file); return file;
}
