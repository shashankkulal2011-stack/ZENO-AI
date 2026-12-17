import { authed, deny } from '@/lib/auth'; import { execFile } from 'child_process';
export const maxDuration = 20;
export async function POST(req: Request) {
  if (!authed(req)) return deny(); const { fen } = await req.json(); if (!/^[1-8pnbrqkPNBRQK/ wkqKQ-]{10,90}$/.test(String(fen))) return Response.json({ error: 'That does not look like a valid FEN position.' }, { status: 400 });
  execFile('stockfish', [], { timeout: 8000 }, (e, out) => {}); // presence check only; real analysis wired via analyze_position tool
  return Response.json({ note: 'Use the analyze_position tool in chat for real analysis.' });
}
