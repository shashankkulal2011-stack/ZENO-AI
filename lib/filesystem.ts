// Read-only access to the user's own standard folders. No writes, no deletes, no folders outside this list.
import path from 'path'; import os from 'os'; import { promises as fs } from 'fs';
const ROOTS: Record<string, string> = { Desktop: 'Desktop', Documents: 'Documents', Downloads: 'Downloads', Pictures: 'Pictures', Videos: 'Videos', Music: 'Music' };
function resolveIn(folder: string, sub = '') {
  const base = ROOTS[folder]; if (!base) throw new Error('folder must be one of: ' + Object.keys(ROOTS).join(', '));
  const root = path.join(os.homedir(), base); const p = path.resolve(root, String(sub || '').replace(/^[/\\]+/, ''));
  if (!p.startsWith(root)) throw new Error('That path is outside the allowed folder.'); return { root, p };
}
export async function listMyFiles(folder: string, sub = '') {
  const { p } = resolveIn(folder, sub); const items = await fs.readdir(p, { withFileTypes: true }).catch(() => { throw new Error('Folder not found.'); });
  return items.slice(0, 200).map(e => ({ name: e.name, type: e.isDirectory() ? 'folder' : 'file' }));
}
export async function readMyFile(folder: string, sub: string) {
  const { p } = resolveIn(folder, sub); if (!/\.(txt|md|csv|json|log|ini|cfg)$/i.test(p)) throw new Error('Only plain text files can be read this way.');
  const st = await fs.stat(p).catch(() => { throw new Error('File not found.'); }); if (st.size > 300000) throw new Error('File is larger than 300 KB.');
  return (await fs.readFile(p, 'utf8')).slice(0, 15000);
}
