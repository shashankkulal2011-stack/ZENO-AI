'use client';
export const SECTIONS: [string, string, string][] = [
  ['home', 'Home', '◈'], ['chat', 'AI Chat', '✦'], ['codex', 'Codex', '⌨'], ['video', 'Video Studio', '🎬'], ['image', 'Image Studio', '🖼'], ['youtube', 'YouTube Studio', '▶'],
  ['game', 'Game Studio', '🎮'], ['web', 'Website Builder', '🌐'], ['app', 'App Builder', '📱'], ['research', 'Research', '🔎'], ['agents', 'Agents', '🤖'],
  ['repos', 'Repository Hub', '⎇'], ['files', 'Files', '📁'], ['notify', 'Notifications', '🔔'], ['settings', 'Settings', '⚙'],
];
export default function Sidebar({ sec, setSec, unread }: { sec: string; setSec: (s: string) => void; unread: number }) {
  return <nav className="sidebar" aria-label="Sections">{SECTIONS.map(([id, label, ic]) => <button key={id} className={sec === id ? 'on' : ''} onClick={() => setSec(id)}><span style={{ width: 18 }}>{ic}</span>{label}{id === 'notify' && unread > 0 && <span className="badge no">{unread}</span>}</button>)}</nav>;
}
