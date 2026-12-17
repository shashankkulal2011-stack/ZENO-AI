import { authed, deny } from '@/lib/auth'; import * as C from '@/lib/computer'; import { think, extractJson, asMode } from '@/lib/pipeline'; import { describeImage } from '@/lib/images';
export const maxDuration = 300;
export async function GET(req: Request) { return authed(req) ? Response.json({ enabled: C.enabled(), windows: process.platform === 'win32', actions: C.ACTIONS }) : deny(); }
export async function POST(req: Request) {
  if (!authed(req)) return deny(); const b = await req.json();
  try {
    if (b.action === 'stop') { C.requestStop(); return Response.json({ ok: true }); }
    if (b.action === 'script_text') return Response.json({ text: await C.scriptText(String(b.name).replace(/[^\w-]/g, '')) });
    if (b.action === 'plan') {   // natural language -> list of allowed steps. Nothing executes here.
      if (!C.enabled()) return Response.json({ error: 'Computer control is OFF. Turn it on in Settings → Computer control.' }, { status: 400 });
      const q = `Convert the user's instruction into a short plan for controlling a Windows PC. Allowed actions and args: open_app{name}, open_url{url https only}, type_text{text}, key{keys}, mouse_move{x,y}, click{x,y,button,double}, scroll{amount}, switch_window{title}, list_windows{}, screenshot{}, search_files{query,folder?}, create_folder{parent,name}, wait{seconds}. Allowed apps: notepad, calculator, paint, explorer, chrome, edge, firefox, vscode, word, excel, powerpoint. Allowed keys: enter, tab, esc, up, down, left, right, ctrl+c/v/x/a/z/s/f/t/w/l, ctrl+tab, alt+tab, f5. If the task needs clicking something you cannot see, first add a screenshot step. NEVER delete, send messages, purchase or change security settings; if asked, return {"steps":[],"refused":"reason"}. Return ONLY JSON: {"steps":[{"action":"","args":{},"why":""}]}.\n\nInstruction: ${String(b.instruction).slice(0, 600)}`;
      const r = await think([{ role: 'user', content: q }], asMode(b.mode || 'medium'), req.signal, undefined, { noCache: true, maxTokens: 1500, json: true }); const j = extractJson(r.text); const steps = (j.steps || []).slice(0, 12);
      for (const s of steps) { C.validate(s); s.text = C.describe(s); } return Response.json({ steps, refused: j.refused || null });
    }
    if (b.action === 'run_plan') { if (b.approved !== true) return Response.json({ error: 'Approval required.' }, { status: 409 }); return Response.json(await C.runPlan(b.steps, f => describeImage(f))); }
    if (b.action === 'run') { if (b.approved !== true) return Response.json({ error: 'Approval required.' }, { status: 409 }); C.validate(b.step); return Response.json({ out: await C.execute(b.step) }); }
    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); }
}
