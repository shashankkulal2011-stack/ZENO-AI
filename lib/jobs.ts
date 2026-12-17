// Long-running jobs with truthful, step-by-step progress. Only ONE heavy job at a time (protects a 4 GB laptop).
export type StepState = 'pending' | 'running' | 'done' | 'skipped' | 'failed';
export type Job = { id: string; title: string; status: 'running' | 'done' | 'failed' | 'cancelled'; steps: { name: string; state: StepState; detail?: string }[]; result?: any; error?: string; startedAt: number; endedAt?: number; ctl: AbortController };
const jobs = new Map<string, Job>();
export type Setter = (i: number, state: StepState, detail?: string) => void;
export function startJob(title: string, names: string[], fn: (j: Job, set: Setter) => Promise<any>) {
  if ([...jobs.values()].some(j => j.status === 'running')) throw new Error('Another job is still running. Wait for it or stop it first (one heavy job at a time keeps this PC responsive).');
  const j: Job = { id: crypto.randomUUID().slice(0, 8), title, status: 'running', steps: names.map(name => ({ name, state: 'pending' as StepState })), startedAt: Date.now(), ctl: new AbortController() };
  jobs.set(j.id, j); const set: Setter = (i, state, detail) => { j.steps[i] = { ...j.steps[i], state, detail }; };
  fn(j, set).then(r => { j.result = r; j.status = 'done'; }).catch(e => { j.status = j.ctl.signal.aborted ? 'cancelled' : 'failed'; j.error = j.ctl.signal.aborted ? 'Stopped.' : e.message; const r = j.steps.find(s => s.state === 'running'); if (r) r.state = 'failed'; }).finally(() => { j.endedAt = Date.now(); if (jobs.size > 12) jobs.delete(jobs.keys().next().value as string); });
  return j.id;
}
export const view = (j: Job) => { const { ctl, ...r } = j; return r; };
export const getJob = (id: string) => { const j = jobs.get(id); return j ? view(j) : null; };
export const listJobs = () => [...jobs.values()].reverse().map(view);
export const cancelJob = (id: string) => { const j = jobs.get(id); if (j && j.status === 'running') { j.ctl.abort(); return true; } return false; };
