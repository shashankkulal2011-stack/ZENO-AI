import { authed, deny } from '@/lib/auth'; import * as W from '@/lib/workspace'; import { zip } from '@/lib/zipstore'; import { think, extractJson, asMode } from '@/lib/pipeline';
import { promises as fs } from 'fs'; import path from 'path';
export const maxDuration = 300;
export async function GET(req: Request) {   // download a project as .zip
  if (!authed(req)) return deny(); const n = new URL(req.url).searchParams.get('download'); if (!n) return Response.json({ projects: await W.listProjects() });
  try { const files = []; for (const f of (await W.tree(n)).filter(x => x.type === 'file')) files.push({ name: f.path, data: await fs.readFile(path.join(W.projDir(n), f.path)) });
    return new Response(zip(files), { headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${W.safeName(n)}.zip"` } }); } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); }
}
export async function POST(req: Request) {
  if (!authed(req)) return deny(); const b = await req.json();
  try {
    switch (b.action) {
      case 'projects': return Response.json({ projects: await W.listProjects() });
      case 'create': return Response.json({ name: await W.createProject(b.name) });
      case 'tree': return Response.json({ tree: await W.tree(b.project) });
      case 'read': return Response.json({ content: await W.readProjectFile(b.project, b.path) });
      case 'write': return Response.json(await W.writeProjectFile(b.project, b.path, String(b.content ?? '')));
      case 'backups': return Response.json({ backups: await W.backups(b.project) });
      case 'restore': return Response.json({ ok: await W.restore(b.project, String(b.stamp), String(b.path)) });
      case 'git': return Response.json({ out: await W.git(b.project, b.git, b.message) });
      case 'run': { try { return Response.json(await W.runCommand(b.project, b.cmd, b.approved === true)); } catch (e: any) { return Response.json({ error: e.message, needsApproval: e.message === 'APPROVAL_REQUIRED' }, { status: e.message === 'APPROVAL_REQUIRED' ? 409 : 400 }); } }
      case 'preview': { const files = []; for (const f of (await W.tree(b.project)).filter(x => x.type === 'file' && /\.(html|css|js)$/.test(x.path))) files.push({ path: f.path, content: await W.readProjectFile(b.project, f.path) }); return Response.json({ html: W.bundlePreview(files) }); }
      case 'ai': { // INSPECT FIRST: the model sees the file list and the contents of relevant files, then proposes edits. Nothing is written until the user applies them.
        const tr = (await W.tree(b.project)).filter(x => x.type === 'file'); const want = new Set<string>(b.files || []); let ctx = '';
        for (const f of tr) if ((want.has(f.path) || tr.length <= 6) && (f.size || 0) < 30000 && /\.(html|css|js|ts|tsx|json|py|md|txt)$/.test(f.path)) ctx += `\n--- ${f.path} ---\n${await W.readProjectFile(b.project, f.path)}\n`;
        const prompt = `You are the ZENO coding agent. Project "${b.project}" files: ${tr.map(f => f.path).join(', ') || '(empty)'}\nCurrent contents:${ctx || ' (none)'}\n\nTask: ${String(b.prompt).slice(0, 3000)}\n\nReply with ONLY JSON: {"summary":"what you did and why","edits":[{"path":"relative/path","content":"FULL new file content"}],"commands":["optional safe commands such as npm install, node app.js, npm test"]}. Keep existing behaviour unless the task says otherwise. Never include secrets.`;
        const r = await think([{ role: 'user', content: prompt }], asMode(b.mode || process.env.ZENO_MODE), req.signal, undefined, { noCache: true, maxTokens: 8000, json: true });
        const j = extractJson(r.text); const edits = [];
        for (const e of (j.edits || []).slice(0, 12)) { let old = ''; try { old = await W.readProjectFile(b.project, e.path); } catch {} edits.push({ path: e.path, content: String(e.content), isNew: !old && !tr.some(f => f.path === e.path), diff: W.lineDiff(old, String(e.content)) }); }
        return Response.json({ summary: j.summary, edits, commands: (j.commands || []).slice(0, 5), stages: r.stages });
      }
      default: return Response.json({ error: 'Unknown action' }, { status: 400 });
    }
  } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); }
}
