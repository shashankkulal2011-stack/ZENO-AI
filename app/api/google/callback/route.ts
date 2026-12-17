import { exchange } from '@/lib/google';
export async function GET(req: Request) {
  const u = new URL(req.url); let msg = 'YouTube connected. You can close this tab and return to Zeno.';
  try { if (u.searchParams.get('error')) throw new Error(u.searchParams.get('error')!); await exchange(u.searchParams.get('code') || '', u.searchParams.get('state') || ''); }
  catch (e: any) { msg = 'Connection failed: ' + String(e.message).replace(/[<>&]/g, ''); }
  return new Response(`<body style="font:18px system-ui;background:#0a0e1a;color:#e6ecf5;padding:40px">${msg}</body>`, { headers: { 'Content-Type': 'text/html' } });
}
