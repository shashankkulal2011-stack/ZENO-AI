import { authed, deny } from '@/lib/auth'; import * as S from '@/lib/selfdev'; import { think, extractJson, asMode } from '@/lib/pipeline'; import { lineDiff } from '@/lib/workspace';
export const maxDuration = 300;
export async function POST(req: Request) {
  if (!authed(req)) return deny(); const b = await req.json();
  try {
    switch (b.action) {
      case 'status': return Response.json(await S.status());
      case 'prepare': return Response.json(await S.prepare());
      case 'changed': return Response.json({ changed: await S.changed() });
      case 'test': return Response.json(await S.test());
      case 'deploy': return Response.json(await S.deploy(b.approved === true));
      case 'rollback': return Response.json(await S.rollback());
      case 'apply': { const done = []; for (const e of (b.edits || []).slice(0, 10)) done.push(await S.writeSandbox(e.path, String(e.content))); return Response.json({ written: done }); }
      case 'ai': {   // step 1: AI picks which of its own files to inspect; step 2: reads them; step 3: proposes edits (never applied here)
        const all = await S.listFiles(); const mode = asMode(b.mode || process.env.ZENO_MODE);
        const pickR = await think([{ role: 'user', content: `You are ZENO improving your own source code. Task: ${String(b.prompt).slice(0, 1500)}\nFiles:\n${all.join('\n')}\n\nReturn ONLY JSON {"files":["up to 6 relevant paths to inspect"]}` }], 'balance', req.signal, undefined, { noCache: true, maxTokens: 400, json: true });
        const chosen = (extractJson(pickR.text).files || []).filter((f: string) => all.includes(f)).slice(0, 6); let ctx = ''; for (const f of chosen) ctx += `\n--- ${f} ---\n${await S.readSandbox(f)}\n`;
        const r = await think([{ role: 'user', content: `You are ZENO improving your own source code (Next.js + Electron). Inspected files:${ctx}\n\nTask: ${String(b.prompt).slice(0, 1500)}\n\nRules: change as little as possible; keep existing features working; you may NOT edit security files (${(await S.status()).protectedFiles.join(', ')}); no code that runs system commands. Return ONLY JSON {"summary":"","risks":"","edits":[{"path":"","content":"FULL new file content"}]}` }], mode, req.signal, undefined, { noCache: true, maxTokens: 9000, json: true });
        const j = extractJson(r.text); const edits = [];
        for (const e of (j.edits || []).slice(0, 8)) { try { const p = S.checkPath(e.path); let old = ''; try { old = await S.readSandbox(p); } catch {} edits.push({ path: p, content: String(e.content), diff: lineDiff(old, String(e.content)), isNew: !old }); } catch (er: any) { edits.push({ path: String(e.path), blocked: er.message, diff: [], content: '' }); } }
        return Response.json({ summary: j.summary, risks: j.risks, inspected: chosen, edits, stages: r.stages });
      }
      default: return Response.json({ error: 'Unknown action' }, { status: 400 });
    }
  } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); }
}
