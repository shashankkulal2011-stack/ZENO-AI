'use client';
import { useEffect, useRef, useState } from 'react';
import Reactor, { RState } from '@/components/Reactor'; import Icon from '@/components/Icon'; import SettingsPanel from '@/components/SettingsPanel';
type Step = { type: string; text: string; tool?: string; args?: any }; type Item = { role: 'user' | 'assistant'; content: string; steps?: Step[]; agent?: string };
const fileOf = (t: string) => { const m = t.replace(/\\\\/g, '\\').match(/[A-Za-z]:\\[^"]*?\.data\\(?:videos|thumbnails|generated|uploads|screens)\\[^"]*?\.(?:mp4|jpg|jpeg|png|webp)/i); return m ? m[0] : null; };
const CHIPS: [string, string][] = [
  ['Make today\'s videos', 'Create and prepare today\'s videos using the autopilot rules.'],
  ['Monetize my channel', 'Monetize my channel: check how close I am to Partner Program eligibility, tell me honestly what it will take, give me a 60-day plan, and set up autopilot for me.'],
  ['Analyze channel', 'Analyze my YouTube channel and my recent videos. Tell me what works and what to improve.'],
  ['Analytics', 'Show my analytics for the last 28 days and explain them simply.'],
  ['Trending', 'What is trending on YouTube in India right now? Suggest 3 topics that fit my channel.'],
  ['Video ideas', 'Give me 5 original video ideas for my channel based on my recent videos and current trends, with a title for each.'],
  ['Comments', 'Check the latest comments on my channel and suggest replies for the important ones.'],
  ['Today\'s schedule', 'Show my calendar for today and tomorrow and help me plan the day.'],
  ['Learn from results', 'Review how my recent videos performed using analytics. Find what worked best and save 3 short lessons with remember so you can use them for future ideas.'],
  ['Improve yourself', 'Look at your own code, find ONE small improvement that would help me most, and propose it as a single edit.'],
];
const n = (x: any) => x === undefined || x === null ? '–' : Number(x).toLocaleString('en-IN');
function inline(t: string, k: number) {
  const parts = t.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((p, i) => p.startsWith('**') ? <b key={k + '-' + i}>{p.slice(2, -2)}</b> : p.startsWith('`') ? <code key={k + '-' + i} style={{ background: 'rgba(255,138,31,.12)', padding: '1px 5px' }}>{p.slice(1, -1)}</code> : p);
}
function renderMd(text: string) {
  const lines = text.split('\n'); const out: any[] = []; let list: string[] | null = null;
  const flush = () => { if (list) { out.push(<ul key={out.length} style={{ margin: '4px 0', paddingLeft: 18 }}>{list.map((li, i) => <li key={i}>{inline(li, i)}</li>)}</ul>); list = null; } };
  lines.forEach((ln, i) => {
    const h = ln.match(/^(#{1,3})\s+(.*)/); const li = ln.match(/^[-*]\s+(.*)/);
    if (h) { flush(); out.push(<div key={i} style={{ fontWeight: 600, color: 'var(--g)', margin: '6px 0 2px' }}>{inline(h[2], i)}</div>); }
    else if (li) { list = list || []; list.push(li[1]); }
    else { flush(); if (ln.trim()) out.push(<div key={i}>{inline(ln, i)}</div>); else out.push(<div key={i} style={{ height: 6 }} />); }
  }); flush(); return <>{out}</>;
}
function toWav(chunks: Float32Array[], rate: number): Blob {
  const len = chunks.reduce((a, c) => a + c.length, 0), all = new Float32Array(len); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  const ratio = rate / 16000, cnt = Math.floor(len / ratio), pcm = new Int16Array(cnt);
  for (let i = 0; i < cnt; i++) { const s = Math.max(-1, Math.min(1, all[Math.floor(i * ratio)])); pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff; }
  const buf = new ArrayBuffer(44 + cnt * 2), v = new DataView(buf), w = (p: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(p + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + cnt * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, cnt * 2, true);
  new Int16Array(buf, 44).set(pcm); return new Blob([buf], { type: 'audio/wav' });
}
import Sidebar from '@/components/Sidebar'; import SectionHost from '@/components/Sections';
export default function Home() {
  const [tok, setTok] = useState(''); const [items, setItems] = useState<Item[]>([]); const [text, setText] = useState(''); const [heard, setHeard] = useState('');
  const [busy, setBusy] = useState(false); const [st, setSt] = useState<any>(null); const [mem, setMem] = useState<any[]>([]); const [tasks, setTasks] = useState<any[]>([]);
  const [ap, setAp] = useState<any>(null); const [br, setBr] = useState<any>(null); const [briefBusy, setBriefBusy] = useState(false); const [yt, setYt] = useState<any>(null);
  const [sys, setSys] = useState<any>(null); const [bat, setBat] = useState<any>(null); const [online, setOnline] = useState(true); const [now, setNow] = useState<Date | null>(null);
  const [rec, setRec] = useState<'idle' | 'rec' | 'work'>('idle'); const [speaking, setSpeaking] = useState(false); const [voiceOn, setVoiceOn] = useState(false); const [voiceName, setVoiceNameS] = useState('');
  const [ag, setAg] = useState<any>(null); const [preview, setPreview] = useState<{ url: string; video: boolean } | null>(null); const [showSet, setShowSet] = useState(false); const [note, setNote] = useState('');
  const [sec, setSec] = useState('home'); const [unread, setUnread] = useState(0); const seenNote = useRef(0);
  const [light, setLight] = useState(false); const [wakeOn, setWakeOn] = useState(false); const wakeRef = useRef<any>(null);
  const [camOn, setCamOn] = useState(false); const [scrOn, setScrOn] = useState(false);
  const [attach, setAttach] = useState<{ id: string; name: string; context: string } | null>(null); const [attBusy, setAttBusy] = useState(false);
  const [convo, setConvo] = useState(false); const recog = useRef<any>(null); const fileIn = useRef<HTMLInputElement>(null); const [unlockVoice, setUnlockVoice] = useState(false); const [unlocking, setUnlocking] = useState(false);
  const end = useRef<HTMLDivElement>(null); const abort = useRef<AbortController | null>(null); const stopRec = useRef<null | (() => Promise<Blob>)>(null); const lastYt = useRef(0); const level = useRef(0); const hist = useRef(false);
  const H = (t = tok) => ({ Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' });
  const setVoiceName = (v: string) => { setVoiceNameS(v); localStorage.setItem('voiceName', v); };
  async function refresh(t = tok) {
    try {
      const [a, b, c, e] = await Promise.all([fetch('/api/status', { headers: H(t) }), fetch('/api/memory', { headers: H(t) }), fetch('/api/tasks', { headers: H(t) }), fetch('/api/briefing', { headers: H(t) })]);
      if (a.status === 401) { setSt(null); return; } if (!a.ok) { setOnline(false); return; }
      const s = await a.json(); setSt(s); setOnline(true); setMem(await b.json()); setTasks(await c.json()); if (e.ok) setBr(await e.json());
      if (s.youtubeConnected && Date.now() - lastYt.current > 120000) { lastYt.current = Date.now(); fetch('/api/youtube/channel', { headers: H(t) }).then(r => r.ok ? r.json() : null).then(j => j && setYt(j)).catch(() => {}); }
    } catch { setOnline(false); }
  }
  useEffect(() => {
    const theme = localStorage.getItem('theme') || 'dark'; document.documentElement.setAttribute('data-theme', theme); setLight(theme === 'light');
    const m = location.hash.match(/^#auto=(.+)$/); if (m) { const t = decodeURIComponent(m[1]); sessionStorage.setItem('ut', t); setTok(t); refresh(t); history.replaceState(null, '', location.pathname); }
    else { const t = sessionStorage.getItem('ut') || ''; if (t) { setTok(t); refresh(t); } }
    setVoiceOn(localStorage.getItem('voice') === '1'); setVoiceNameS(localStorage.getItem('voiceName') || '');
    const f = () => { const x = sessionStorage.getItem('ut'); if (x) refresh(x); }, vis = () => { document.body.dataset.hidden = document.hidden ? '1' : '0'; };
    window.addEventListener('focus', f); document.addEventListener('visibilitychange', vis); setNow(new Date()); const clk = setInterval(() => setNow(new Date()), 1000);
    (navigator as any).getBattery?.().then((b: any) => { const u = () => setBat({ lvl: Math.round(b.level * 100), chg: b.charging }); u(); b.addEventListener('levelchange', u); b.addEventListener('chargingchange', u); }).catch(() => {});
    return () => { window.removeEventListener('focus', f); document.removeEventListener('visibilitychange', vis); clearInterval(clk); };
  }, []);
  const loggedIn = !!st;
  useEffect(() => {
    if (!loggedIn) return; const poll = async () => {
      if (document.hidden) return;
      try { const r = await fetch('/api/system', { headers: H() }); if (r.ok) { setSys(await r.json()); setOnline(true); } else setOnline(false); } catch { setOnline(false); }
      try { const a = await fetch('/api/autopilot', { headers: H() }); if (a.ok) setAp(await a.json()); } catch {}
      try { const a = await fetch('/api/agents', { headers: H() }); if (a.ok) setAg(await a.json()); } catch {}
    }; poll(); const iv = setInterval(poll, 3000); return () => clearInterval(iv);
  }, [loggedIn, tok]);
  useEffect(() => { if (loggedIn && !hist.current) { hist.current = true; fetch('/api/history', { headers: H() }).then(r => r.ok ? r.json() : []).then(h => setItems(h.map((x: any) => ({ role: x.role, content: x.content })))).catch(() => {}); } }, [loggedIn]);
  useEffect(() => {   // desktop toast when a connected source reports a new message (never shows the message text)
    if (!loggedIn) return; const poll = async () => { try { const r = await fetch('/api/notifications', { headers: H() }); if (!r.ok) return; const j = await r.json(); const un = j.items.filter((n: any) => !n.read); setUnread(un.length);
      const fresh = un.filter((n: any) => n.ts > seenNote.current); if (seenNote.current && fresh.length && !j.mute && 'Notification' in window) { if (Notification.permission === 'default') await Notification.requestPermission(); if (Notification.permission === 'granted') fresh.slice(-3).forEach((n: any) => new Notification('ZENO · ' + n.app, { body: n.sender ? 'New message from ' + n.sender : 'New message', silent: true })); }
      seenNote.current = Math.max(seenNote.current, ...j.items.map((n: any) => n.ts), Date.now() - 1); } catch {} }; seenNote.current = 0; poll(); const iv = setInterval(poll, 10000); return () => clearInterval(iv);
  }, [loggedIn]);
  useEffect(() => { const off = (window as any).zeno?.on('task:stop', () => { stopSpeaking(); abort.current?.abort(); }); return () => off?.(); }, []);
  useEffect(() => { if (loggedIn) fetch('/api/settings', { headers: H() }).then(r => r.ok ? r.json() : null).then(j => j && setWakeOn(j.plain.ZENO_WAKE_WORD === '1')).catch(() => {}); }, [loggedIn]);
  useEffect(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!loggedIn || !wakeOn || !SR || (window as any).zeno || convo || rec !== 'idle') { wakeRef.current?.stop(); wakeRef.current = null; return; }
    const r = new SR(); r.continuous = true; r.interimResults = false; r.lang = 'en-IN';
    r.onresult = (e: any) => {
      const t = e.results[e.results.length - 1][0].transcript.toLowerCase(); if (!t.includes('zeno')) return;
      const after = t.split('zeno').slice(1).join('zeno').replace(/^[,.\s]+/, '');
      if (after.trim().length > 2) go(after.trim()); else if (!convo) toggleConvo();
    };
    r.onerror = () => {}; r.onend = () => { if (wakeRef.current === r) try { r.start(); } catch {} };
    wakeRef.current = r; try { r.start(); } catch {}
    return () => { if (wakeRef.current === r) { wakeRef.current = null; try { r.stop(); } catch {} } };
  }, [loggedIn, wakeOn, convo, rec]);
  useEffect(() => end.current?.scrollIntoView({ behavior: 'smooth' }), [items, busy]);
  const audioEl = useRef<HTMLAudioElement | null>(null); const ampStop = useRef(false);
  function speakBrowser(t: string) {
    if (!('speechSynthesis' in window)) return; const u = new SpeechSynthesisUtterance(t.slice(0, 700)), vs = speechSynthesis.getVoices();
    const v = /[\u0900-\u097F]/.test(t) ? vs.find(x => x.lang.startsWith('hi')) : (vs.find(x => x.name === voiceName) || vs.find(x => /david/i.test(x.name))); if (v) u.voice = v; u.rate = 1.05;
    u.onstart = () => setSpeaking(true); u.onend = () => setSpeaking(false); u.onerror = () => setSpeaking(false); u.onboundary = () => { level.current = 0.5 + Math.random() * 0.5; }; speechSynthesis.cancel(); speechSynthesis.speak(u);
  }
  async function speak(t: string, force = false) {
    if (!(voiceOn || force)) return;
    try {
      const r = await fetch('/api/speak', { method: 'POST', headers: H(), body: JSON.stringify({ text: t }) });
      const ct = r.headers.get('content-type') || ''; if (!r.ok || !ct.startsWith('audio/')) return speakBrowser(t);
      const url = URL.createObjectURL(await r.blob()); const audio = new Audio(url); audioEl.current = audio;
      const ctx = new AudioContext(); const src = ctx.createMediaElementSource(audio); const an = ctx.createAnalyser(); an.fftSize = 256; src.connect(an); an.connect(ctx.destination);
      const buf = new Uint8Array(an.frequencyBinCount); ampStop.current = false;
      const pump = () => { if (ampStop.current) return; an.getByteFrequencyData(buf); const avg = buf.reduce((a, b) => a + b, 0) / buf.length / 255; level.current = avg;
        if (!audio.ended && !audio.paused) setTimeout(pump, 70); };
      audio.onplay = () => { setSpeaking(true); pump(); }; audio.onended = () => { setSpeaking(false); ampStop.current = true; URL.revokeObjectURL(url); ctx.close().catch(() => {}); }; audio.onerror = () => { setSpeaking(false); ampStop.current = true; };
      await audio.play().catch(() => speakBrowser(t));
    } catch { speakBrowser(t); }
  }
  const stopSpeaking = () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); ampStop.current = true; audioEl.current?.pause(); setSpeaking(false); };
  async function captureVision(kind: 'camera' | 'screen'): Promise<string> {
    const stream = kind === 'camera' ? await navigator.mediaDevices.getUserMedia({ video: true }) : await (navigator.mediaDevices as any).getDisplayMedia({ video: true });
    try {
      const video = document.createElement('video'); video.srcObject = stream; await video.play().catch(() => {});
      await new Promise(r => setTimeout(r, 250));
      const canvas = document.createElement('canvas'); canvas.width = video.videoWidth || 640; canvas.height = video.videoHeight || 480;
      canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
      const r = await fetch('/api/vision', { method: 'POST', headers: H(), body: JSON.stringify({ image: dataUrl, kind }) }); const j = await r.json();
      if (!r.ok) throw new Error(j.error); return j.text;
    } finally { stream.getTracks().forEach((t: any) => t.stop()); }
  }
  function voiceCommand(raw: string): boolean {
    const t = raw.toLowerCase().trim().replace(/^(hey |hi |ok |okay )?zeno[,.]?\s*/, '');
    const say = (s: string) => setItems(i => [...i, { role: 'assistant', content: s }]);
    if (/^stop$/.test(t)) { stopSpeaking(); abort.current?.abort(); say('Stopped.'); return true; }
    if (/^listen$/.test(t)) { if (rec === 'idle') mic(); return true; }
    if (/^mute$/.test(t)) { if (rec === 'rec') mic(); if (convo) toggleConvo(); return true; }
    return false;
  }
  async function go(msg: string, base: Item[] = items) {
    if (!msg.trim() || busy) return;
    if (voiceCommand(msg)) { setItems(i => [...i, { role: 'user', content: msg }]); return; }
    stopSpeaking();
    const camHit = camOn && /can you see me|what am i (holding|wearing)|describe (what('?s| is) in front of (me|you)|look at me)/i.test(msg);
    const scrHit = scrOn && /(my screen|this screen|this page|this error|this app)\b.*(see|read|explain|summarize|help|what)|what('?s| is) on my screen|find the .* (button|icon)/i.test(msg);
    let visionCtx = ''; let visionErr = '';
    if (camHit || scrHit) { setBusy(true); try { visionCtx = `\n\n[${scrHit ? 'Screen' : 'Camera'} just now] ${await captureVision(scrHit ? 'screen' : 'camera')}`; } catch (e: any) { visionErr = 'Could not use the ' + (scrHit ? 'screen' : 'camera') + ': ' + e.message; } }
    const pending = attach; setAttach(null);
    const withAttach = `${msg}${pending ? `\n\n${pending.context}` : ''}${visionCtx}`; const shown = `${msg}${pending ? `  📎 ${pending.name}` : ''}${camHit || scrHit ? (scrHit ? '  🖥️' : '  📷') : ''}`;
    if (visionErr) setItems(i => [...i, { role: 'assistant', content: visionErr }]);
    const sendItems = [...base, { role: 'user', content: withAttach } as Item]; const next = [...base, { role: 'user', content: shown } as Item]; setItems(next); setText(''); setBusy(true); abort.current = new AbortController();
    try {
      const r = await fetch('/api/chat', { method: 'POST', headers: H(), signal: abort.current.signal, body: JSON.stringify({ messages: sendItems.slice(-20).map(({ role, content }) => ({ role, content })) }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error);
      const fin = j.steps.find((s: Step) => s.type === 'final')?.text ?? '';
      setItems([...next, { role: 'assistant', content: fin, steps: j.steps.filter((s: Step) => s.type !== 'final'), agent: j.agent?.name }]); speak(fin); lastYt.current = 0; refresh();
    } catch (err: any) { setItems([...next, { role: 'assistant', content: `Failed: ${err.name === 'AbortError' ? 'cancelled' : err.message}` }]); }
    setBusy(false);
  }
  async function showFile(f: string) {
    const r = await fetch('/api/media?file=' + encodeURIComponent(f), { headers: { Authorization: `Bearer ${tok}` } }); if (!r.ok) { setNote('Could not open the file.'); return; }
    setPreview({ url: URL.createObjectURL(await r.blob()), video: /\.mp4$/i.test(f) });
  }
  async function approve(s: Step) {
    const r = await fetch('/api/approve', { method: 'POST', headers: H(), body: JSON.stringify({ tool: s.tool, args: s.args }) }); const j = await r.json();
    setItems(i => [...i, { role: 'assistant', content: r.ok ? 'Done: ' + j.result : 'Failed: ' + j.error }]); refresh();
  }
  async function mic() {
    if (rec === 'work') return; stopSpeaking();
    if (rec === 'rec') {
      setRec('work');
      try {
        const blob = await stopRec.current!(); const r = await fetch('/api/voice', { method: 'POST', headers: { Authorization: `Bearer ${tok}` }, body: blob }); const j = await r.json();
        if (!r.ok) throw new Error(j.error); setRec('idle'); if (j.text) { setHeard(j.text); go(j.text); } else setHeard('I did not hear anything. Try again.');
      } catch (e: any) { setRec('idle'); setHeard('Voice failed: ' + e.message); }
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const ctx = new AudioContext(), src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 1, 1), an = ctx.createAnalyser(), chunks: Float32Array[] = [], rate = ctx.sampleRate;
      an.fftSize = 512; const buf = new Uint8Array(an.fftSize); const iv = setInterval(() => { an.getByteTimeDomainData(buf); let s = 0; for (const x of buf) { const d = (x - 128) / 128; s += d * d; } level.current = Math.min(1, Math.sqrt(s / buf.length) * 4); }, 50);
      proc.onaudioprocess = e => { if (chunks.length * 4096 < rate * 60) chunks.push(new Float32Array(e.inputBuffer.getChannelData(0))); };
      src.connect(proc); src.connect(an); proc.connect(ctx.destination); setHeard('Listening…');
      stopRec.current = async () => { clearInterval(iv); level.current = 0; proc.disconnect(); src.disconnect(); stream.getTracks().forEach(t => t.stop()); await ctx.close(); return toWav(chunks, rate); }; setRec('rec');
    } catch { setHeard('I cannot use the microphone. Allow it in Windows Settings > Privacy > Microphone.'); }
  }
  async function ctl(action: string) { const r = await fetch('/api/autopilot/control', { method: 'POST', headers: H(), body: JSON.stringify({ action }) }); const j = await r.json(); setNote(j.message || j.error || ''); const a = await fetch('/api/autopilot', { headers: H() }); if (a.ok) setAp(await a.json()); }
  async function refreshNow() { await refresh(); try { const a = await fetch('/api/autopilot', { headers: H() }); if (a.ok) setAp(await a.json()); const g = await fetch('/api/agents', { headers: H() }); if (g.ok) setAg(await g.json()); } catch {} }
  async function pickFile(e: any) {
    const f = e.target.files?.[0]; if (fileIn.current) fileIn.current.value = ''; if (!f) return; setAttBusy(true);
    const fd = new FormData(); fd.append('file', f);
    try { const r = await fetch('/api/upload', { method: 'POST', headers: { Authorization: `Bearer ${tok}` }, body: fd }); const j = await r.json(); if (!r.ok) throw new Error(j.error); setAttach({ id: j.id, name: j.name, context: j.context }); }
    catch (err: any) { setHeard('Attach failed: ' + err.message); } setAttBusy(false);
  }
  function toggleConvo() {
    if (convo) { recog.current?.stop(); setConvo(false); return; }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { setHeard('Conversation mode needs a Chromium-based browser (it works inside the Zeno app).'); return; }
    const r = new SR(); r.continuous = true; r.interimResults = true; r.lang = 'en-IN';
    r.onresult = (e: any) => { const t = e.results[e.results.length - 1]; setHeard(t[0].transcript); if (t.isFinal && t[0].transcript.trim()) go(t[0].transcript.trim()); };
    r.onerror = () => {}; r.onend = () => { if (recog.current) try { r.start(); } catch {} };
    recog.current = r; setConvo(true); try { r.start(); } catch {}
  }
  useEffect(() => { if (!convo) recog.current = null; }, [convo]);
  async function voiceUnlock() {
    setUnlocking(true); setHeard('Listening for your password…');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const ctx = new AudioContext(), src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 1, 1), chunks: Float32Array[] = [], rate = ctx.sampleRate;
      proc.onaudioprocess = e => { if (chunks.length * 4096 < rate * 6) chunks.push(new Float32Array(e.inputBuffer.getChannelData(0))); }; src.connect(proc); proc.connect(ctx.destination);
      await new Promise(res => setTimeout(res, 4000)); proc.disconnect(); src.disconnect(); stream.getTracks().forEach(t => t.stop()); await ctx.close();
      const r = await fetch('/api/unlock-voice', { method: 'POST', body: toWav(chunks, rate) }); const j = await r.json();
      if (j.ok && j.token) { setTok(j.token); sessionStorage.setItem('ut', j.token); await refresh(j.token); } else setHeard(j.error || 'Did not match. Try typing your password.');
    } catch { setHeard('Could not use the microphone.'); } setUnlocking(false);
  }
  const rstate: RState = !online ? 'offline' : rec === 'rec' ? 'listening' : rec === 'work' ? 'processing' : busy ? 'thinking' : speaking ? 'speaking' : 'idle';
  const label = { offline: 'SYSTEM OFFLINE', idle: 'SYSTEM ONLINE', listening: 'LISTENING', thinking: 'THINKING', processing: 'PROCESSING', speaking: 'SPEAKING' }[rstate];
  if (!st) return <main style={{ display: 'grid', placeItems: 'center', height: '100dvh' }}><div style={{ width: 360, textAlign: 'center' }}>
    <Reactor state="idle" level={level} /><div className="brand" style={{ margin: '14px 0' }}>ZENO</div><p className="mu">Enter your access password.</p>
    <form className="cmd" onSubmit={async e => { e.preventDefault(); sessionStorage.setItem('ut', tok); await refresh(); }}><input type="password" value={tok} onChange={e => setTok(e.target.value)} aria-label="Access password" /><button>Unlock</button></form>
    {heard && <p className="mu" style={{ marginTop: 8 }}>{heard}</p>}
    <p style={{ marginTop: 10 }}><button type="button" disabled={unlocking} onClick={voiceUnlock}><Icon n="mic" s={13} />{unlocking ? 'Listening…' : 'Unlock by voice'}</button></p>
    </div></main>;
  const conn: any = typeof navigator !== 'undefined' ? (navigator as any).connection : null; const cpu = sys?.cpu ?? 0, ram = sys?.ramPct ?? 0;
  const apState = !ap ? '…' : ap.running ? 'WORKING' : !ap.cfg.enabled ? 'OFF' : ap.cfg.paused ? 'PAUSED' : 'ARMED';
  const acts: { x: string; t: string }[] = [...(ap?.live?.steps || []).map((s: any) => ({ t: s.type, x: 'AUTOPILOT · ' + s.text })), ...items.flatMap(i => i.steps || []).slice(-6).map(s => ({ t: s.type, x: s.text }))].slice(-10);
  return <div className="shell">
    <header className="top"><span className="brand">ZENO</span><span className={'pill' + (online ? '' : ' off')}><i />{online ? 'SYSTEM ONLINE' : 'SYSTEM OFFLINE'}</span><span className="pill mu">BRAIN · {(st.lastUsed || st.active).toUpperCase()}</span>
      <div className="row2" style={{ margin: 0 }}>{(['balance', 'medium', 'ultra', 'max'] as const).map(m => <button key={m} className={st.mode === m ? 'on' : ''} title={m === st.mode ? st.modeInfo?.label : ''} onClick={async () => { await fetch('/api/settings', { method: 'POST', headers: H(), body: JSON.stringify({ set: { ZENO_MODE: m } }) }); refresh(); }}>{m.toUpperCase()}</button>)}</div>
      <div className="clock"><b>{now ? now.toLocaleTimeString('en-IN', { hour12: false }) : '--:--:--'}</b><span>{now?.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()}</span></div>
      <button className="danger" onClick={() => { abort.current?.abort(); stopSpeaking(); ctl('stop'); }} aria-label="Emergency stop">⏹ STOP</button>
      <button onClick={refreshNow} aria-label="Refresh">⟳ Refresh</button>
      <button onClick={() => { const v = light ? 'dark' : 'light'; document.documentElement.setAttribute('data-theme', v); localStorage.setItem('theme', v); setLight(!light); }} aria-label="Toggle theme">{light ? 'Dark mode' : 'Light mode'}</button>
      <button onClick={() => setShowSet(true)} aria-label="Settings"><Icon n="gear" />Settings</button></header>
    <div className={'main side s-' + sec}>
      <Sidebar sec={sec} setSec={setSec} unread={unread} />
      {sec === 'home' && <div className="col">
        <section className="hf"><div className="lb">System</div>
          <div className="kv"><span>CPU</span><b>{sys ? cpu + '%' : '–'}</b></div><div className="bar"><i style={{ width: cpu + '%' }} /></div>
          <div className="kv"><span>RAM</span><b>{sys ? `${ram}% of ${sys.ramGB} GB` : '–'}</b></div><div className="bar"><i style={{ width: ram + '%' }} /></div>
          <div className="kv"><span>Battery</span><b>{bat ? `${bat.lvl}%${bat.chg ? ' charging' : ''}` : 'n/a'}</b></div>
          <div className="kv"><span>Network</span><b className={online && (typeof navigator === 'undefined' || navigator.onLine) ? 'ok' : 'bad'}>{typeof navigator !== 'undefined' && navigator.onLine ? (conn?.effectiveType || 'online').toUpperCase() : 'OFFLINE'}</b></div>
          <div className="kv"><span>Cores</span><b>{sys?.cores ?? '–'}</b></div><div className="kv"><span>Uptime</span><b>{sys ? sys.uptimeH + ' h' : '–'}</b></div><div className="kv"><span>OS</span><b>{sys?.os ?? '–'}</b></div></section>
        <section className="hf"><div className="lb">YouTube</div>{st.youtubeConnected ? <>
          <div className="kv"><span>Subscribers</span><b>{n(yt?.channel.subscribers)}</b></div><div className="kv"><span>Total views</span><b>{n(yt?.channel.views)}</b></div><div className="kv"><span>Videos</span><b>{n(yt?.channel.videos)}</b></div></>
          : <><div className="mu">Not connected.</div><div className="row2"><button onClick={() => setShowSet(true)}>Connect in Settings</button></div></>}</section>
        <section className="hf"><div className="lb">Services</div><div className="row2" style={{ marginTop: 0 }}>{[['YouTube', st.youtubeConnected], ['FFmpeg', st.ffmpeg]].map(([k, v]: any) => <span key={k} className={'tag ' + (v ? 'ok' : 'bad')}>{k} {v ? 'READY' : 'OFF'}</span>)}<span className="tag ok">MEDIA {2 + ['pixabay', 'unsplash', 'pexels'].filter(k => st.media?.[k]).length} SOURCES</span></div></section>
      </div>}
      {(sec === 'home' || sec === 'chat') && <div className="stage">
        <Reactor state={rstate} level={level} onClick={() => speaking && stopSpeaking()} /><div className="rxs">{label}</div><div className="heard">{heard && `“${heard}”`}</div>
        <div className="log">{items.length === 0 && <div className="b">Namaste. Speak or type a command in English, Hindi or Hinglish.</div>}
          {items.map((m, i) => <div key={i} style={{ display: 'contents' }}>
            {m.agent && <div className="step">AGENT · {m.agent.toUpperCase()}</div>}
            {m.steps?.map((s, k) => s.type === 'approval' ? <div key={k} className="step approval">{s.text}<div className="row2"><button onClick={() => approve(s)}>Approve</button></div></div> : <div key={k} className={'step ' + s.type}>{s.type === 'tool' ? '> ' : ''}{s.text}{s.type === 'result' && fileOf(s.text) && <span className="row2"><button onClick={() => showFile(fileOf(s.text)!)}>Preview</button></span>}</div>)}
            <div className={'b' + (m.role === 'user' ? ' u' : '')}>{m.role === 'assistant' ? renderMd(m.content) : m.content}</div>
            {m.role === 'assistant' && m.content && <div className="mact"><button onClick={() => navigator.clipboard.writeText(m.content)}>Copy</button>{i === items.length - 1 && !busy && <button onClick={() => { const u = items.map(x => x.role).lastIndexOf('user'); if (u >= 0) go(items[u].content.replace(/\s+(📎|🖥️|📷).*$/, ''), items.slice(0, u)); }}>Regenerate</button>}</div>}</div>)}<div ref={end} /></div>
        <div className="chips">{CHIPS.map(([l, p]) => <button key={l} disabled={busy} onClick={() => go(p)}>{l}</button>)}</div>
        <div className="row2" style={{ padding: '0 0 6px' }}>
          <button className={camOn ? 'on' : ''} onClick={() => { const v = !camOn; setCamOn(v); }} title="Allow Zeno to answer camera questions like &quot;can you see me&quot;">📷 Camera Qs {camOn ? 'on' : 'off'}</button>
          <button className={scrOn ? 'on' : ''} onClick={() => { const v = !scrOn; setScrOn(v); }} title="Allow Zeno to answer screen questions like &quot;what's on my screen&quot;">🖥️ Screen Qs {scrOn ? 'on' : 'off'}</button>
        </div>
        {attach && <div className="row2" style={{ padding: '0 0 6px' }}><span className="tag">📎 {attach.name}</span><button onClick={() => setAttach(null)}><Icon n="x" s={11} /></button></div>}
        <form className="cmd" onSubmit={e => { e.preventDefault(); go(text); }}>
          <input ref={fileIn} type="file" accept=".png,.jpg,.jpeg,.webp,.txt,.md,.csv,.json" style={{ display: 'none' }} onChange={pickFile} />
          <button type="button" disabled={attBusy} onClick={() => fileIn.current?.click()} aria-label="Attach file">{attBusy ? '…' : '📎'}</button>
          <button type="button" className={rec === 'rec' ? 'on' : ''} onClick={mic} aria-label="Microphone"><Icon n={rec === 'rec' ? 'stop' : 'mic'} />{rec === 'rec' ? 'Stop' : rec === 'work' ? '…' : 'Speak'}</button>
          <button type="button" className={convo ? 'on' : ''} onClick={toggleConvo} aria-label="Conversation mode" title="Continuous back-and-forth voice (English)">{convo ? 'Talking…' : 'Conversation'}</button>
          <input value={text} onChange={e => setText(e.target.value)} placeholder="Command Zeno…" aria-label="Command" />
          <button type="button" className={voiceOn ? 'on' : ''} onClick={() => { const v = !voiceOn; setVoiceOn(v); localStorage.setItem('voice', v ? '1' : '0'); if (!v) stopSpeaking(); }} aria-label="Spoken replies"><Icon n={voiceOn ? 'vol' : 'mute'} /></button>
          {busy ? <button type="button" className="danger" onClick={() => abort.current?.abort()}>Cancel</button> : <button><Icon n="send" />Send</button>}</form>
      </div>}
      {sec === 'home' && <div className="col">
        <section className="hf"><div className="lb">AI brain</div><div className="kv"><span>Active</span><b>{st.active.toUpperCase()}</b></div><div className="kv"><span>Model</span><b>{st.model}</b></div>
          <div className="kv"><span>Last answered by</span><b>{st.lastUsed ? st.lastUsed.toUpperCase() : '–'}</b></div><div className="kv"><span>Brains configured</span><b>{Object.values(st.providers).filter((p: any) => p.configured).length} / 5</b></div></section>
        <section className="hf"><div className="lb">Autopilot · {apState}</div>
          {ap && <><div className="kv"><span>Today shorts</span><b>{ap.today.short} / {ap.cfg.shortsPerDay}</b></div><div className="kv"><span>Today long</span><b>{ap.today.long} / {ap.cfg.longPerDay}</b></div><div className="kv"><span>Publishing</span><b>{ap.cfg.mode.toUpperCase()}</b></div>
            <div className="row2"><button onClick={() => ctl('start')} disabled={ap.running}><Icon n="play" s={13} />Start</button>{ap.cfg.paused ? <button onClick={() => ctl('resume')}>Resume</button> : <button onClick={() => ctl('pause')} disabled={!ap.cfg.enabled}><Icon n="pause" s={13} />Pause</button>}<button className="danger" onClick={() => ctl('stop')} disabled={!ap.cfg.enabled && !ap.running}><Icon n="stop" s={13} />Stop</button></div>
            {note && <div className="mu" style={{ marginTop: 6, fontSize: 12 }}>{note}</div>}
            <div className="lb" style={{ marginTop: 12 }}>Task history</div><div className="acts">{ap.log.length === 0 && <div>No runs yet.</div>}{[...ap.log].reverse().slice(0, 6).map((e: any, i: number) => <div key={i}><span className={e.ok ? 'ok' : 'bad'}>{e.ok ? 'DONE' : 'FAIL'}</span> {e.kind || ''} · {e.title || e.note}</div>)}</div></>}</section>
        <section className="hf"><div className="lb" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>Agents · task manager<button onClick={refreshNow} aria-label="Refresh">⟳</button></div>{ag && (ag.live.length === 0 ? <div className="mu">All agents idle.</div> : ag.live.map((r: any) => <div key={r.id} style={{ marginBottom: 8 }}><div className="kv"><span>{r.agent.toUpperCase()} · {r.task.slice(0, 28)}</span><b>{Math.round(r.ms / 1000)}s</b></div><div className="bar"><i style={{ width: r.progress + '%' }} /></div></div>))}
          {ag && <div className="acts">{ag.runs.slice(0, 4).map((r: any) => <div key={r.id}><span className={r.status === 'done' ? 'ok' : r.status === 'failed' ? 'bad' : 'mu'}>{r.status.toUpperCase()}</span> {r.agent} · {Math.round((r.ms || 0) / 1000)}s</div>)}</div>}</section>
        <section className="hf"><div className="lb">Activity</div><div className="acts">{acts.length === 0 && <div>Waiting for commands.</div>}{[...acts].reverse().map((a, i) => <div key={i} className={a.t === 'error' ? 'bad' : ''}>{a.x.slice(0, 140)}</div>)}</div></section>
        <section className="hf"><div className="lb">Tasks ({tasks.length})</div><div className="acts">{tasks.length === 0 && <div>No open tasks. Say “add task …”.</div>}{tasks.map(t => <div key={t.id}>{t.text}{t.due ? ` (${t.due})` : ''}</div>)}</div></section>
        <section className="hf"><div className="lb">Briefing</div>{br?.text ? <div className="acts" style={{ maxHeight: 120 }}>{br.text.slice(0, 500)}</div> : <div className="mu">No briefing yet.</div>}
          <div className="row2"><button disabled={briefBusy} onClick={async () => { setBriefBusy(true); await fetch('/api/briefing', { method: 'POST', headers: H() }); await refresh(); setBriefBusy(false); }}>{briefBusy ? 'Preparing…' : 'Prepare'}</button>{br?.text && <button onClick={() => speak(br.text, true)}>Read aloud</button>}</div></section>
        <section className="hf"><div className="lb">Memory ({mem.length})</div><div className="acts">{mem.length === 0 && <div>Nothing saved. Say “remember …”.</div>}{mem.slice(-6).map(m => <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}><span>{m.text}</span><button onClick={async () => { await fetch('/api/memory?id=' + m.id, { method: 'DELETE', headers: H() }); refresh(); }} aria-label="Delete memory"><Icon n="x" s={11} /></button></div>)}</div>
          {mem.length > 0 && <div className="row2"><button className="danger" onClick={async () => { if (confirm('Delete all memories?')) { await fetch('/api/memory', { method: 'DELETE', headers: H() }); refresh(); } }}>Clear all</button></div>}</section>
      </div>}
      {sec !== 'home' && sec !== 'chat' && <SectionHost sec={sec} tok={tok} H={H} setSec={setSec} openSettings={() => setShowSet(true)} mode={st?.mode || 'balance'} />}
    </div>
    {preview && <div className="overlay" onClick={() => { URL.revokeObjectURL(preview.url); setPreview(null); }}><div className="hf" onClick={e => e.stopPropagation()} style={{ maxWidth: '92vw', maxHeight: '90vh' }}>{preview.video ? <video src={preview.url} controls autoPlay style={{ maxWidth: '88vw', maxHeight: '78vh' }} /> : <img src={preview.url} alt="Preview" style={{ maxWidth: '88vw', maxHeight: '78vh' }} />}<div className="row2"><button onClick={() => { URL.revokeObjectURL(preview.url); setPreview(null); }}>Close</button></div></div></div>}
    {showSet && <SettingsPanel tok={tok} onClose={() => setShowSet(false)} onChanged={() => refresh()} voiceName={voiceName} setVoiceName={setVoiceName} />}
  </div>;
}
