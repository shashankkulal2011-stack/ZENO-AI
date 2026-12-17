// SSRF-safe HTTPS fetching: validates the IP at connect time (stops DNS rebinding), re-checks every redirect, caps size and time.
import https from 'https'; import dns from 'dns'; import net from 'net';
const priv4 = (ip: string) => { const [a, b] = ip.split('.').map(Number); return a === 10 || a === 127 || a === 0 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)); };
export function isPrivate(ip: string) {
  if (net.isIPv4(ip)) return priv4(ip);
  if (net.isIPv6(ip)) { const l = ip.toLowerCase(); if (l === '::1' || l === '::') return true; const m = l.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/); if (m) return priv4(m[1]); return /^(fc|fd|fe[89ab])/.test(l); }
  return true;
}
const lookup: any = (host: string, opts: any, cb: any) => dns.lookup(host, { all: true }, (err, addrs) => {
  if (err) return cb(err); const ok = addrs.filter(a => !isPrivate(a.address)); if (!ok.length) return cb(new Error('Blocked: address is not public'));
  if (opts?.all) return cb(null, ok); cb(null, ok[0].address, ok[0].family);
});
function get(u: URL, max: number, ms: number): Promise<{ status: number; location?: string; body: Buffer }> {
  return new Promise((res, rej) => {
    const req = https.get(u, { lookup, headers: { 'User-Agent': 'Zeno/1.0' } } as any, r => {
      const sc = r.statusCode || 0;
      if (sc >= 300 && sc < 400 && r.headers.location) { r.resume(); return res({ status: sc, location: r.headers.location, body: Buffer.alloc(0) }); }
      const parts: Buffer[] = []; let n = 0;
      r.on('data', (c: Buffer) => { n += c.length; if (n > max) { req.destroy(); rej(new Error('Too large')); } else parts.push(c); });
      r.on('end', () => res({ status: sc, body: Buffer.concat(parts) })); r.on('error', rej);
    });
    req.setTimeout(ms, () => req.destroy(new Error('Timed out'))); req.on('error', rej);
  });
}
export async function safeFetchBuffer(url: string, max: number, ms = 15000): Promise<Buffer> {
  let u = new URL(url);
  for (let i = 0; i < 4; i++) {
    const host = u.hostname.replace(/^\[|\]$/g, '');
    if (u.protocol !== 'https:' || u.username || u.password) throw new Error('Only plain https links are allowed.');
    if (net.isIP(host) && isPrivate(host)) throw new Error('Blocked: private address.');
    const r = await get(u, max, ms); if (r.location) { u = new URL(r.location, u); continue; }
    if (r.status >= 400) throw new Error(`HTTP ${r.status}`); return r.body;
  }
  throw new Error('Too many redirects.');
}
export async function safeFetchText(url: string) {
  const b = await safeFetchBuffer(url, 3_000_000);
  return b.toString('utf8').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 4000);
}

export async function assertPublicHost(url: string) {
  const u = new URL(url); if (u.protocol !== 'https:' || u.username || u.password) throw new Error('Only plain https links are allowed.');
  const host = u.hostname.replace(/^\[|\]$/g, ''); if (net.isIP(host)) { if (isPrivate(host)) throw new Error('Blocked: private address.'); return; }
  const a = await dns.promises.lookup(host, { all: true }); if (!a.length || a.some(x => isPrivate(x.address))) throw new Error('Blocked: address is not public.');
}
