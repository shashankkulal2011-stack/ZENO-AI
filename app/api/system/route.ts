import { authed, deny } from '@/lib/auth'; import { sysInfo } from '@/lib/sys';
export async function GET(req: Request) { return authed(req) ? Response.json(sysInfo()) : deny(); }
