import { authed, deny } from '@/lib/auth'; import { listTasks } from '@/lib/tasks';
export async function GET(req: Request) { return authed(req) ? Response.json((await listTasks()).filter(t => !t.done)) : deny(); }
