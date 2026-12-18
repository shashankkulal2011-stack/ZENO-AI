// Google OAuth + YouTube. Refresh token is stored server-side in .data/ (local use only).
import { promises as fs } from 'fs'; import path from 'path';
import { dataPath } from './data-dir';
const F = dataPath('google.json'); const env = (k: string) => process.env[k] || ''; const B = 'https://www.googleapis.com/youtube/v3';
const redirect = () => env('GOOGLE_REDIRECT') || 'http://localhost:3000/api/google/callback';
const SCOPES = ['https://www.googleapis.com/auth/youtube.force-ssl', 'https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/yt-analytics.readonly', 'https://www.googleapis.com/auth/calendar.events'];
let state = ''; let cache = { t: '', exp: 0 };
export function authUrl() {
  if (!env('GOOGLE_CLIENT_ID') || !env('GOOGLE_CLIENT_SECRET')) throw new Error('Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.local first.');
  state = crypto.randomUUID();
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: env('GOOGLE_CLIENT_ID'), redirect_uri: redirect(), response_type: 'code', scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent', state });
}
async function tokenReq(extra: Record<string, string>) {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), ...extra }), signal: AbortSignal.timeout(15000) });
  const j = await r.json(); if (!r.ok) throw new Error(j.error_description || j.error); return j;
}
export async function exchange(code: string, s: string) {
  if (!state || s !== state) throw new Error('Invalid sign-in state. Start again from Zeno.'); state = '';
  const j = await tokenReq({ code, redirect_uri: redirect(), grant_type: 'authorization_code' });
  if (!j.refresh_token) throw new Error('No refresh token returned. Remove Zeno at myaccount.google.com/permissions and retry.');
  await fs.mkdir(path.dirname(F), { recursive: true }); await fs.writeFile(F, JSON.stringify({ refresh_token: j.refresh_token, v: 4 })); cache = { t: '', exp: 0 };
}
export const connected = async () => { try { return JSON.parse(await fs.readFile(F, 'utf8')).v === 4; } catch { return false; } };
export const disconnect = async () => { cache = { t: '', exp: 0 }; await fs.rm(F, { force: true }); };
export async function token() {
  if (cache.t && Date.now() < cache.exp) return cache.t;
  const { refresh_token } = JSON.parse(await fs.readFile(F, 'utf8').catch(() => { throw new Error('YouTube is not connected. Click Connect YouTube.'); }));
  const j = await tokenReq({ refresh_token, grant_type: 'refresh_token' }); cache = { t: j.access_token, exp: Date.now() + 50 * 60000 }; return cache.t;
}
async function api(url: string, method = 'GET', body?: any) {
  const r = await fetch(url, { method, headers: { Authorization: `Bearer ${await token()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error?.message || `Google API ${r.status}`); return j;
}
const ID = /^[\w.-]{4,80}$/; const q = encodeURIComponent;
const vids = (items: any[]) => items.map(x => ({ id: x.id, title: x.snippet?.title, channel: x.snippet?.channelTitle, published: x.snippet?.publishedAt?.slice(0, 10), views: x.statistics?.viewCount, likes: x.statistics?.likeCount, comments: x.statistics?.commentCount }));
async function myChannel() { const ch = (await api(`${B}/channels?part=snippet,statistics,contentDetails&mine=true`)).items?.[0]; if (!ch) throw new Error('No YouTube channel found on this Google account.'); return ch; }

export async function ytSummary() {
  const ch = await myChannel();
  const pl = await api(`${B}/playlistItems?part=contentDetails&maxResults=10&playlistId=${ch.contentDetails.relatedPlaylists.uploads}`);
  const ids = pl.items.map((i: any) => i.contentDetails.videoId).join(',');
  const v = ids ? await api(`${B}/videos?part=snippet,statistics&id=${ids}`) : { items: [] };
  return { channel: { title: ch.snippet.title, subscribers: ch.statistics.subscriberCount, views: ch.statistics.viewCount, videos: ch.statistics.videoCount }, recent: vids(v.items) };
}
export async function ytAnalytics() {
  const d = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10); const U = 'https://youtubeanalytics.googleapis.com/v2/reports?ids=channel==MINE';
  const tot = await api(`${U}&startDate=${d(28)}&endDate=${d(1)}&metrics=views,estimatedMinutesWatched,averageViewDuration,subscribersGained,subscribersLost,likes,comments`);
  const top = await api(`${U}&startDate=${d(28)}&endDate=${d(1)}&metrics=views,estimatedMinutesWatched&dimensions=video&sort=-views&maxResults=5`);
  return { period: 'last 28 days', totals: Object.fromEntries(tot.columnHeaders.map((h: any, i: number) => [h.name, tot.rows?.[0]?.[i] ?? 0])), topVideos: top.rows ?? [] };
}
export async function ytTrending(region = 'IN') {
  if (!/^[A-Z]{2}$/.test(region)) region = 'IN';
  return vids((await api(`${B}/videos?part=snippet,statistics&chart=mostPopular&regionCode=${region}&maxResults=15`)).items);
}
export async function ytSearch(query: string) {
  const after = new Date(Date.now() - 7 * 864e5).toISOString();
  const s = await api(`${B}/search?part=snippet&type=video&order=viewCount&maxResults=10&publishedAfter=${after}&q=${q(query.slice(0, 100))}`);
  const ids = s.items.map((i: any) => i.id.videoId).join(','); return ids ? vids((await api(`${B}/videos?part=snippet,statistics&id=${ids}`)).items) : [];
}
export async function ytComments() {
  const ch = await myChannel();
  const c = await api(`${B}/commentThreads?part=snippet&allThreadsRelatedToChannelId=${ch.id}&maxResults=20&order=time`);
  return c.items.map((t: any) => ({ id: t.id, author: t.snippet.topLevelComment.snippet.authorDisplayName, text: String(t.snippet.topLevelComment.snippet.textDisplay).slice(0, 300), videoId: t.snippet.videoId, likes: t.snippet.topLevelComment.snippet.likeCount, replies: t.snippet.totalReplyCount }));
}
export async function ytReply(parentId: string, text: string) {
  if (!ID.test(parentId) || !text || text.length > 500) throw new Error('Bad comment id or text (max 500 characters).');
  await api(`${B}/comments?part=snippet`, 'POST', { snippet: { parentId, textOriginal: text } }); return 'Reply posted.';
}
export async function ytUpdateVideo(id: string, p: { title?: string; description?: string; tags?: string[] }) {
  if (!ID.test(id)) throw new Error('Bad video id.');
  const v = (await api(`${B}/videos?part=snippet&id=${id}`)).items?.[0]; if (!v) throw new Error('Video not found on your channel.');
  const sn = v.snippet; if (p.title) sn.title = String(p.title).slice(0, 100); if (p.description) sn.description = String(p.description).slice(0, 5000); if (Array.isArray(p.tags)) sn.tags = p.tags.slice(0, 30).map(String);
  await api(`${B}/videos?part=snippet`, 'PUT', { id, snippet: { title: sn.title, description: sn.description, tags: sn.tags, categoryId: sn.categoryId } }); return 'Video updated.';
}

export async function ytUpload(file: string, m: { title: string; description?: string; tags?: string[]; privacy?: string; publishAt?: string }) {
  const abs = path.resolve(String(file)); const root = path.resolve(dataPath('videos')); const rel = path.relative(root, abs); if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('Only videos made by Zeno can be uploaded.');
  const st = await fs.stat(abs).catch(() => { throw new Error('Video file not found.'); });
  if (st.size < 1000 || st.size > 500 * 1048576) throw new Error('Video file is empty or larger than 500 MB.');
  const privacy = ['private', 'unlisted', 'public'].includes(String(m.privacy)) ? String(m.privacy) : 'private';
  if (m.publishAt && !/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(m.publishAt)) throw new Error('publishAt must look like 2026-12-01T14:00:00Z');
  const snippet = { title: String(m.title || '').slice(0, 100), description: String(m.description || '').slice(0, 5000), tags: (m.tags || []).slice(0, 30).map(String), categoryId: '22' };
  if (!snippet.title) throw new Error('A title is required.');
  const status: any = { privacyStatus: m.publishAt ? 'private' : privacy, selfDeclaredMadeForKids: false }; if (m.publishAt) status.publishAt = m.publishAt;
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', { method: 'POST',
    headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(st.size) },
    body: JSON.stringify({ snippet, status }), signal: AbortSignal.timeout(30000) });
  if (!init.ok) throw new Error('Upload could not start: ' + (await init.text()).slice(0, 250));
  const loc = init.headers.get('location'); if (!loc) throw new Error('Upload could not start (no upload address).');
  const put = await fetch(loc, { method: 'PUT', headers: { 'Content-Type': 'video/mp4' }, body: (await fs.readFile(abs)) as any, signal: AbortSignal.timeout(20 * 60000) });
  const j = await put.json().catch(() => ({})); if (!put.ok || !j.id) throw new Error('Upload failed: ' + JSON.stringify(j).slice(0, 250));
  return `Uploaded: https://youtu.be/${j.id} (privacy: ${j.status?.privacyStatus}). Until Google audits your project, API uploads can stay private: open YouTube Studio to publish.`;
}

export async function ytMonetization() {
  const ch = await myChannel(); const d = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const a = await api(`https://youtubeanalytics.googleapis.com/v2/reports?ids=channel==MINE&startDate=${d(365)}&endDate=${d(1)}&metrics=estimatedMinutesWatched`);
  return { subscribers: +ch.statistics.subscriberCount, subscribersHidden: ch.statistics.hiddenSubscriberCount, allWatchHoursLast365Days: Math.round((a.rows?.[0]?.[0] ?? 0) / 60),
    note: 'These hours include Shorts and private/unlisted videos. Only PUBLIC long-form hours count. Official numbers: YouTube Studio > Earn.',
    thresholds: { now: '1,000 subscribers + 4,000 public long-form watch hours (12 months) OR 10 million Shorts views (90 days)', from_2027_02_01: '1,000 subscribers + 8,000 hours OR 20 million Shorts views', fanFunding: '500 subscribers + 3 public uploads in 90 days + 3,000 hours OR 3 million Shorts views' } };
}

const CAL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'; const TZ = 'Asia/Kolkata';
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?(Z|[+-]\d\d:\d\d)?$/; const CID = /^[\w-]{5,100}$/;
const evo = (x: any) => ({ id: x.id, title: x.summary, start: x.start?.dateTime || x.start?.date, end: x.end?.dateTime || x.end?.date, where: x.location });
export async function calEvents(days = 1) {
  const d = Math.min(Math.max(Math.floor(+days) || 1, 1), 14); const ist = new Date(Date.now() + 330 * 60000); ist.setUTCHours(0, 0, 0, 0);
  const min = new Date(ist.getTime() - 330 * 60000); const max = new Date(min.getTime() + d * 864e5);
  const j = await api(`${CAL}?timeMin=${q(min.toISOString())}&timeMax=${q(max.toISOString())}&singleEvents=true&orderBy=startTime&maxResults=25`); return (j.items || []).map(evo);
}
const tm = (s: any) => { if (!ISO.test(String(s))) throw new Error('Times must look like 2026-12-01T15:30:00 (India time) or end with Z.'); return { dateTime: String(s), timeZone: TZ }; };
export async function calCreate(a: any) {
  if (!a.title || String(a.title).length > 200) throw new Error('A title (max 200 characters) is required.');
  const e = await api(CAL, 'POST', { summary: String(a.title), description: a.description ? String(a.description).slice(0, 2000) : undefined, location: a.location ? String(a.location).slice(0, 200) : undefined, start: tm(a.start), end: tm(a.end) });
  return `Event created: ${e.summary} (${e.start?.dateTime}). Id: ${e.id}`;
}
export async function calUpdate(id: string, a: any) {
  if (!CID.test(id)) throw new Error('Bad event id.'); const body: any = {};
  if (a.title) body.summary = String(a.title).slice(0, 200); if (a.start) body.start = tm(a.start); if (a.end) body.end = tm(a.end); if (a.description) body.description = String(a.description).slice(0, 2000);
  if (!Object.keys(body).length) throw new Error('Nothing to change.'); await api(`${CAL}/${id}`, 'PATCH', body); return 'Event updated.';
}
export async function calDelete(id: string) { if (!CID.test(id)) throw new Error('Bad event id.'); await api(`${CAL}/${id}`, 'DELETE'); return 'Event deleted.'; }

export async function ytUpdateChannelDescription(desc: string) {
  const ch = await myChannel(); const b = (await api(`${B}/channels?part=brandingSettings&id=${ch.id}`)).items?.[0]?.brandingSettings || { channel: {} };
  b.channel.description = String(desc).slice(0, 1000); await api(`${B}/channels?part=brandingSettings`, 'PUT', { id: ch.id, brandingSettings: b });
  return 'Channel description updated. The YouTube API cannot change the channel name or profile photo — change those yourself in YouTube Studio or your Google Account.';
}
