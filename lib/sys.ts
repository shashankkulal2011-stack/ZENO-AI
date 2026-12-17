import os from 'os';
const times = () => { let idle = 0, total = 0; for (const c of os.cpus()) { for (const t of Object.values(c.times)) total += t; idle += c.times.idle; } return { idle, total }; };
let last = times();
export function sysInfo() {
  const n = times(), di = n.idle - last.idle, dt = n.total - last.total; last = n;
  return { cpu: dt > 0 ? Math.round(100 * (1 - di / dt)) : 0, ramPct: Math.round(100 * (1 - os.freemem() / os.totalmem())), ramGB: +(os.totalmem() / 1073741824).toFixed(1), cores: os.cpus().length, uptimeH: +(os.uptime() / 3600).toFixed(1), os: `${os.type()} ${os.release()}` };
}
