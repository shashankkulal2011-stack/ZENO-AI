import { authed, deny } from '@/lib/auth'; import { getJob, listJobs, cancelJob } from '@/lib/jobs'; import { startVideoJob } from '@/lib/videojob';
export async function GET(req: Request) { if (!authed(req)) return deny(); const id = new URL(req.url).searchParams.get('id'); return id ? (getJob(id) ? Response.json(getJob(id)) : Response.json({ error: 'No such job' }, { status: 404 })) : Response.json({ jobs: listJobs().slice(0, 8) }); }
export async function POST(req: Request) {
  if (!authed(req)) return deny(); const b = await req.json();
  try { if (b.action === 'video') return Response.json({ id: startVideoJob({ title: String(b.title || 'Video').slice(0, 80), scenes: b.scenes, bible: String(b.bible || '').slice(0, 600), style: String(b.style || '').slice(0, 120), vertical: !!b.vertical, useClips: !!b.useClips }) });
    if (b.action === 'cancel') return Response.json({ ok: cancelJob(String(b.id)) }); return Response.json({ error: 'Unknown action' }, { status: 400 }); } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); }
}
