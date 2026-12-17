// Piper: free, local, offline text-to-speech (GPL-licensed, runs entirely on this PC — no cloud, no per-use cost).
import { promises as fs } from 'fs'; import path from 'path'; import { execFile } from 'child_process'; import { safeFetchBuffer } from './netsafe';
const DIR = path.join(process.cwd(), '.data', 'piper'); const EXE = path.join(DIR, 'piper.exe');
export const VOICES: Record<string, string> = { 'amy (US English, female)': 'en_US-amy-medium', 'ryan (US English, male)': 'en_US-ryan-medium', 'alba (UK English, female)': 'en_GB-alba-medium', 'northern-english-male (UK English, male)': 'en_GB-northern_english_male-medium' };
const voiceFiles = (v: string) => ({ onnx: path.join(DIR, 'voices', v + '.onnx'), cfg: path.join(DIR, 'voices', v + '.onnx.json') });
export const installed = async () => !!(await fs.stat(EXE).catch(() => null));
export const installedVoices = async () => { const d = path.join(DIR, 'voices'); const f = await fs.readdir(d).catch(() => [] as string[]); return [...new Set(f.filter(x => x.endsWith('.onnx')).map(x => x.replace(/\.onnx$/, '')))]; };
export async function installPiper() {
  await fs.mkdir(DIR, { recursive: true });
  const buf = await safeFetchBuffer('https://github.com/OHF-Voice/piper1-gpl/releases/latest/download/piper_windows_amd64.zip', 150e6, 180000).catch(e => { throw new Error('Could not download Piper: ' + e.message); });
  const zipPath = path.join(DIR, 'piper.zip'); await fs.writeFile(zipPath, buf);
  await new Promise<void>((res, rej) => execFile('powershell', ['-NoProfile', '-Command', `Expand-Archive -Force -Path '${zipPath}' -DestinationPath '${DIR}'`], { timeout: 60000 }, e => e ? rej(e) : res()));
  if (!(await installed())) throw new Error('Downloaded, but piper.exe was not found after unpacking — the release layout may have changed.');
  return 'Piper installed.';
}
export async function installVoice(name: string) {
  const id = VOICES[name]; if (!id) throw new Error('Unknown voice. Choices: ' + Object.keys(VOICES).join(', '));
  const { onnx, cfg } = voiceFiles(id); await fs.mkdir(path.dirname(onnx), { recursive: true });
  const base = `https://huggingface.co/rhasspy/piper-voices/resolve/main/${id.split('-')[0].replace('_', '/')}/${id.split('-')[1]}/${id.split('-')[2]}/${id}`;
  await fs.writeFile(onnx, await safeFetchBuffer(`${base}.onnx`, 100e6, 120000)); await fs.writeFile(cfg, await safeFetchBuffer(`${base}.onnx.json`, 2e6, 30000));
  return `Voice "${name}" installed.`;
}
export async function speak(text: string, voiceName: string) {
  if (!(await installed())) throw new Error('Piper is not installed. Use install_piper first.');
  const id = VOICES[voiceName] || (await installedVoices())[0]; if (!id) throw new Error('No Piper voice installed yet.');
  const { onnx } = voiceFiles(id); if (!(await fs.stat(onnx).catch(() => null))) throw new Error(`Voice "${voiceName}" is not downloaded. Use install_piper_voice first.`);
  const dir = path.join(process.cwd(), '.data', 'audio'); await fs.mkdir(dir, { recursive: true }); const out = path.join(dir, `${Date.now()}-piper.wav`);
  await new Promise<void>((res, rej) => { const p = execFile(EXE, ['--model', onnx, '--output_file', out], { timeout: 30000 }, e => e ? rej(e) : res()); p.stdin?.end(String(text).slice(0, 2000)); });
  return out;
}
