import { authed, deny } from '@/lib/auth'; import { saveSettings, settingsView, getTests } from '@/lib/secrets'; import { providerStatus } from '@/lib/brain';
const view = () => ({ ...settingsView(), tests: getTests(), status: providerStatus() });
export async function GET(req: Request) { return authed(req) ? Response.json(view()) : deny(); }
export async function POST(req: Request) {
  if (!authed(req)) return deny(); const b = await req.json();
  try { saveSettings(b.set ?? {}, Array.isArray(b.clear) ? b.clear : []); return Response.json(view()); } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); }
}
