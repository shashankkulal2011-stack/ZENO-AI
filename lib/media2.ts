// Multi-source media manager: Pixabay, Unsplash, Wikimedia Commons, Openverse (+ optional Pexels). API-only access, license filtering, credits, no duplicates.
import { promises as fs } from 'fs'; import path from 'path'; import crypto from 'crypto';
import { dataPath } from './data-dir'; import { safeFetchBuffer } from './netsafe';
const DATA = dataPath(), env = (k: string) => process.env[k] || '', enc = encodeURIComponent, UA = { 'User-Agent': 'Zeno/1.0 (personal video assistant)' };
export type Asset = { file: string; kind: 'image' | 'video'; source: string; id: string; title: string; creator: string; sourceUrl: string; license: string; licenseUrl?: string; attribution: string; commercialOk: boolean; sha?: string };
type Cand = Omit<Asset, 'file' | 'sha'> & { url: string; ext: string; pre?: () => Promise<unknown> };
const IDX = path.join(DATA, 'media-index.json');
const loadIdx = async (): Promise<Record<string, Asset>> => { try { return JSON.parse(await fs.readFile(IDX, 'utf8')); } catch { return {}; } };
export const mediaStatus = () => ({ pixabay: !!env('PIXABAY_API_KEY'), unsplash: !!env('UNSPLASH_ACCESS_KEY'), pexels: !!env('PEXELS_API_KEY'), wikimedia: true, openverse: true });
const getJ = async (u: string, h: any = {}) => { const r = await fetch(u, { headers: { ...UA, ...h }, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`${new URL(u).hostname} answered ${r.status}`); return r.json(); };
const strip = (s: any) => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
type P = (q: string, vertical: boolean, video: boolean) => Promise<Cand[]>;
const providers: Record<string, P> = {
  async pixabay(q, vertical, video) {
    const key = env('PIXABAY_API_KEY'); if (!key) return []; const out: Cand[] = [];
    const img = await getJ(`https://pixabay.com/api/?key=${key}&q=${enc(q)}&image_type=photo&orientation=${vertical ? 'vertical' : 'horizontal'}&safesearch=true&per_page=15&min_width=1280`);
    for (const h of img.hits || []) out.push({ source: 'pixabay', id: String(h.id), kind: 'image', title: strip(h.tags), creator: h.user, sourceUrl: h.pageURL, license: 'Pixabay Content License', licenseUrl: 'https://pixabay.com/service/license-summary/', commercialOk: true, attribution: `Image by ${h.user} from Pixabay`, url: h.largeImageURL, ext: 'jpg' });
    if (video) { const v = await getJ(`https://pixabay.com/api/videos/?key=${key}&q=${enc(q)}&safesearch=true&per_page=8`);
      for (const h of v.hits || []) { const f = h.videos?.large?.url ? h.videos.large : h.videos?.medium; if (!f?.url) continue; out.push({ source: 'pixabay', id: 'v' + h.id, kind: 'video', title: strip(h.tags), creator: h.user, sourceUrl: h.pageURL, license: 'Pixabay Content License', licenseUrl: 'https://pixabay.com/service/license-summary/', commercialOk: true, attribution: `Video by ${h.user} from Pixabay`, url: f.url, ext: 'mp4' }); } }
    return out;
  },
  async unsplash(q, vertical) {
    const key = env('UNSPLASH_ACCESS_KEY'); if (!key) return []; const h = { Authorization: `Client-ID ${key}`, 'Accept-Version': 'v1' };
    const j = await getJ(`https://api.unsplash.com/search/photos?query=${enc(q)}&per_page=12&orientation=${vertical ? 'portrait' : 'landscape'}&content_filter=high`, h);
    return (j.results || []).map((p: any): Cand => ({ source: 'unsplash', id: p.id, kind: 'image', title: strip(p.alt_description || p.description), creator: p.user?.name, sourceUrl: p.links?.html, license: 'Unsplash License', licenseUrl: 'https://unsplash.com/license', commercialOk: true,
      attribution: `Photo by ${p.user?.name} on Unsplash`, url: p.urls?.regular, ext: 'jpg', pre: () => fetch(p.links.download_location, { headers: h, signal: AbortSignal.timeout(10000) }).catch(() => {}) }));
  },
  async pexels(q, vertical) {
    const key = env('PEXELS_API_KEY'); if (!key) return []; const j = await getJ(`https://api.pexels.com/v1/search?query=${enc(q)}&per_page=12&orientation=${vertical ? 'portrait' : 'landscape'}`, { Authorization: key });
    return (j.photos || []).map((p: any): Cand => ({ source: 'pexels', id: String(p.id), kind: 'image', title: strip(p.alt), creator: p.photographer, sourceUrl: p.url, license: 'Pexels License', licenseUrl: 'https://www.pexels.com/license/', commercialOk: true, attribution: `Photo by ${p.photographer} on Pexels`, url: p.src?.large2x, ext: 'jpg' }));
  },
  async wikimedia(q) {
    const j = await getJ(`https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=15&gsrsearch=${enc(q + ' filetype:bitmap')}&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=1920&iiextmetadatafilter=LicenseShortName|LicenseUrl|Artist|NonFree|Restrictions&origin=*`);
    const out: Cand[] = [];
    for (const p of Object.values<any>(j.query?.pages || {})) {
      const i = p.imageinfo?.[0]; if (!i || !/^image\/(jpeg|png)$/.test(i.mime)) continue; const m = i.extmetadata || {}, ls = strip(m.LicenseShortName?.value);
      const ok = /^(CC0|Public domain|PD\b|CC BY\b)/i.test(ls) && !/(SA|ND|NC)\b/i.test(ls) && m.NonFree?.value !== 'true' && !strip(m.Restrictions?.value); if (!ok) continue;
      const artist = strip(m.Artist?.value) || 'Unknown', title = String(p.title).replace(/^File:/, '').replace(/\.\w+$/, '');
      out.push({ source: 'wikimedia', id: String(p.pageid), kind: 'image', title, creator: artist, sourceUrl: `https://commons.wikimedia.org/wiki/${enc(p.title)}`, license: ls, licenseUrl: m.LicenseUrl?.value, commercialOk: true, attribution: `${title} by ${artist}, ${ls}, via Wikimedia Commons`, url: i.thumburl || i.url, ext: i.mime === 'image/png' ? 'png' : 'jpg' });
    } return out;
  },
  async openverse(q) {
    const j = await getJ(`https://api.openverse.org/v1/images/?q=${enc(q)}&license_type=commercial,modification&page_size=15&mature=false`);
    return (j.results || []).filter((r: any) => ['cc0', 'pdm', 'by'].includes(r.license) && /^(jpe?g|png)$/i.test(r.filetype || 'jpg')).map((r: any): Cand => ({ source: 'openverse', id: r.id, kind: 'image', title: strip(r.title), creator: r.creator || 'Unknown', sourceUrl: r.foreign_landing_url, license: `${String(r.license).toUpperCase()}${r.license_version ? ' ' + r.license_version : ''}`, licenseUrl: r.license_url, commercialOk: true, attribution: strip(r.attribution) || `${r.title} by ${r.creator}`, url: r.url, ext: /png/i.test(r.filetype) ? 'png' : 'jpg' }));
  },
};
export async function findMedia(query: string, count = 5, vertical = false, video = false, sources?: string[]) {
  const q = String(query || '').slice(0, 100).trim(); if (!q) throw new Error('A search phrase is required.');
  const n = Math.min(Math.max(Math.floor(+count) || 5, 1), 12), idx = await loadIdx();
  const usedKey = new Set(Object.values(idx).map(a => `${a.source}:${a.id}`)), usedSha = new Set(Object.values(idx).map(a => a.sha));
  const names = (Array.isArray(sources) && sources.length ? sources : Object.keys(providers)).filter(s => providers[s]);
  const res = await Promise.allSettled(names.map(s => providers[s](q, vertical, video))), errs: string[] = [], lists: Cand[][] = [];
  res.forEach((r, i) => r.status === 'fulfilled' ? lists.push(r.value) : errs.push(`${names[i]}: ${(r.reason as any)?.message}`));
  const picked: Cand[] = []; let skipped = 0;
  while (picked.length < n * 2 && lists.some(l => l.length)) for (const l of lists) { const c = l.shift(); if (!c || !c.commercialOk) continue; if (usedKey.has(`${c.source}:${c.id}`)) { skipped++; continue; } picked.push(c); }
  const out: Asset[] = []; await fs.mkdir(path.join(DATA, 'assets'), { recursive: true });
  for (const c of picked) {
    if (out.length >= n) break;
    try {
      await c.pre?.(); const buf = await safeFetchBuffer(c.url, c.kind === 'video' ? 120e6 : 30e6, 90000), sha = crypto.createHash('sha256').update(buf).digest('hex');
      if (usedSha.has(sha) || out.some(o => o.sha === sha)) { skipped++; continue; }
      const file = path.join(DATA, 'assets', `${c.source}-${c.id.replace(/[^\w-]/g, '')}.${c.ext}`); await fs.writeFile(file, buf);
      const { url, ext, pre, ...meta } = c; const a: Asset = { ...meta, file, sha }; idx[file] = a; out.push(a);
    } catch (e: any) { errs.push(`${c.source}:${c.id} ${e.message}`); }
  }
  await fs.mkdir(DATA, { recursive: true }); await fs.writeFile(IDX, JSON.stringify(idx, null, 1));
  if (!out.length) throw new Error('No usable media found. ' + (errs.join('; ') || 'Try different words.'));
  return { assets: out.map(({ sha, id, commercialOk, ...a }) => a), skippedAsDuplicateOrReused: skipped, notes: errs.slice(0, 4) };
}
export async function writeCredits(files: string[], dir: string) {
  const idx = await loadIdx(); const text = files.map(f => idx[path.resolve(f)]).filter(Boolean).map(a => `${a.attribution} — ${a.sourceUrl} — License: ${a.license}${a.licenseUrl ? ` (${a.licenseUrl})` : ''}`).join('\n');
  await fs.writeFile(path.join(dir, 'credits.txt'), text || 'No third-party media used.'); return text;
}
