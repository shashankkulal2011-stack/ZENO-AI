import { authed, deny } from '@/lib/auth'; import { describeFrame } from '@/lib/vision';
export const maxDuration = 40;
export async function POST(req: Request) {
  if (!authed(req)) return deny(); const { image, kind } = await req.json();
  if (typeof image !== 'string' || !image) return Response.json({ error: 'No image received.' }, { status: 400 });
  const instruction = kind === 'screen' ? 'This is a screenshot of the user\'s computer screen. Describe what app/page is open, read any important visible text, and answer naturally as if you just looked at their screen.' : 'This is a camera snapshot of the user. Describe what you see naturally and factually, as if answering "what do you see".';
  try { return Response.json({ text: await describeFrame(String(image).replace(/^data:image\/\w+;base64,/, ''), instruction) }); } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); }
}
