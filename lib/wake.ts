// Local wake-word / command transcription with whisper.cpp (free, offline). Install with Install-Voice.bat.
import { promises as fs, existsSync } from 'fs'; import path from 'path'; import { spawn } from 'child_process'; import { dataPath } from './data-dir';
const dirs = () => [process.env.WHISPER_PATH, dataPath('whisper')].filter(Boolean) as string[];
export function findWhisper() {
  for (const d of dirs()) { const exe = ['whisper-cli.exe', 'main.exe', 'whisper-cli', 'main'].map(n => path.join(d, n)).find(existsSync); const model = ['ggml-tiny.en.bin', 'ggml-base.en.bin', 'models/ggml-tiny.en.bin'].map(n => path.join(d, n)).find(existsSync); if (exe && model) return { exe, model }; }
  return null;
}
export async function transcribe(wav: Buffer): Promise<string> {
  const w = findWhisper(); if (!w) throw new Error('NO_ENGINE'); const dir = dataPath('tmp'); await fs.mkdir(dir, { recursive: true }); const f = path.join(dir, `w${Date.now()}.wav`); await fs.writeFile(f, wav);
  try { return await new Promise<string>((res, rej) => { const p = spawn(w.exe, ['-m', w.model, '-f', f, '-nt', '-np', '-t', '2'], { windowsHide: true }); let o = ''; p.stdout.on('data', d => o += d); const t = setTimeout(() => { p.kill(); rej(new Error('whisper timed out')); }, 20000);
    p.on('error', rej); p.on('close', () => { clearTimeout(t); res(o.trim()); }); }); } finally { fs.rm(f, { force: true }).catch(() => {}); }
}
