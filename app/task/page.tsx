'use client';
// Floating task window ("premium command centre"): input, mic, mode + model selectors, live progress, results, stop / minimize / expand, attachments, voice reply control.
import { useEffect, useRef, useState } from 'react';
declare global { interface Window { zeno?: any } }
type Step = { type: string; text: string; tool?: string; args?: any };
type Msg = { role: 'user' | 'assistant'; content: string; steps?: Step[]; agent?: string };
const MODES = ['balance', 'medium', 'ultra', 'max'] as const;
function toWav(chunks: Float32Array[], rate: number): Blob {
  const len = chunks.reduce((a, c) => a + c.length, 0), all = new Float32Array(len); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  const ratio = rate / 16000, cnt = Math.floor(len / ratio), pcm = new Int16Array(cnt);
  for (let i = 0; i < cnt; i++) { const s = Math.max(-1, Math.min(1, all[Math.floor(i * ratio)])); pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff; }
  const buf = new ArrayBuffer(44 + cnt * 2), v = new DataView(buf), w = (p: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(p + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + cnt * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, cnt * 2, true);
  new Int16Array(buf, 44).set(pcm); return new Blob([buf], { type: 'audio/wav' });
}
const FILE_RE = /[^\s"'`]*\.data[\\/](?:videos|generated|thumbnails)[\\/][^\s"'`]+?\.(?:mp4|png|jpg|jpeg|webp)/gi;
export default function TaskWindow() {
  const [tok, setTok] = useState(''); const [st, setSt] = useState<any>(null); const [msgs, setMsgs] = useState<Msg[]>([]); const [text, setText] = useState(''); const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<any>(null); const [att, setAtt] = useState<{ name: string; context: string; kind: string }[]>([]); const [voice, setVoice] = useState(false); const [rec, setRec] = useState(false);
  const [media, setMedia] = useState<{ url: string; video: boolean }[]>([]); const [note, setNote] = useState('');
  const abort = useRef<AbortController | null>(null); const audio = useRef<HTMLAudioElement | null>(null); const stopRec = useRef<null | (() => Blob)>(null); const end = useRef<HTMLDivElement>(null); const fileIn = useRef<HTMLInputElement>(null); const imgIn = useRef<HTMLInputElement>(null);
  const tokRef = useRef(''); tokRef.current = tok; const msgsRef = useRef<Msg[]>([]); msgsRef.current = msgs; const busyRef = useRef(false); busyRef.current = busy; const voiceRef = useRef(false); voiceRef.current = voice;
  const H = (t = tokRef.current) => ({ Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' });
  async function getTok() { const t = (await window.zeno?.getToken?.()) || sessionStorage.getItem('ut') || ''; if (t && t !== tokRef.current) { setTok(t); tokRef.current = t; } return t; }
  async function refresh() { const t = await getTok(); if (!t) return; try { const r = await fetch('/api/status', { headers: H(t) }); if (r.ok) setSt(await r.json()); } catch {} }
  useEffect(() => {
    setVoice(localStorage.getItem('taskVoice') === '1'); refresh(); const iv = setInterval(refresh, 8000);
    const offs = [window.zeno?.on('task:wake', refresh), window.zeno?.on('task:prompt', (p: string) => { setText(p); setTimeout(() => send(p), 100); }), window.zeno?.on('task:stop', stopAll), window.zeno?.on('task:read', readNote)];
    return () => { clearInterval(iv); offs.forEach(o => o?.()); };
  }, []);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, live]);
  useEffect(() => { if (!busy) { setLive(null); return; } const iv = setInterval(async () => { try { const r = await fetch('/api/agents', { headers: H() }); if (r.ok) { const j = await r.json(); setLive(j.live?.[0] || null); } } catch {} }, 1200); return () => clearInterval(iv); }, [busy]);
  function speakNow(t: string) { if (!voiceRef.current || !t) return; stopSpeech(); fetch('/api/speak', { method: 'POST', headers: H(), body: JSON.stringify({ text: t.slice(0, 1500) }) }).then(async r => { if (r.ok && (r.headers.get('content-type') || '').startsWith('audio/')) { const a = new Audio(URL.createObjectURL(await r.blob())); audio.current = a; a.play().catch(() => {}); } else browserSpeak(t); }).catch(() => browserSpeak(t)); }
  const browserSpeak = (t: string) => { if ('speechSynthesis' in window) { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(t.slice(0, 600))); } };
  function stopSpeech() { audio.current?.pause(); if ('speechSynthesis' in window) speechSynthesis.cancel(); }
  function stopAll() { abort.current?.abort(); stopSpeech(); if (stopRec.current) { stopRec.current(); stopRec.current = null; setRec(false); } }
  async function readNote() { const r = await fetch('/api/notifications', { method: 'POST', headers: H(), body: JSON.stringify({ action: 'read' }) }); const j = await r.json(); const n = j.note; const line = n ? `${n.app}${n.sender ? ' from ' + n.sender : ''}: ${n.text}` : 'There are no notifications to read.'; setMsgs(m => [...m, { role: 'assistant', content: line }]); const was = voiceRef.current; voiceRef.current = true; speakNow(line); voiceRef.current = was; }
  async function showFiles(all: string) { const found = [...new Set(all.match(FILE_RE) || [])].slice(0, 4); const out = []; for (const f of found) { try { const r = await fetch('/api/media?file=' + encodeURIComponent(f), { headers: { Authorization: 'Bearer ' + tokRef.current } }); if (r.ok) out.push({ url: URL.createObjectURL(await r.blob()), video: /\.mp4$/i.test(f) }); } catch {} } if (out.length) setMedia(out); }
  async function send(raw?: string) {
    const msg = (raw ?? text).trim(); if (!msg || busyRef.current) return; const t = await getTok(); if (!t) { setNote('Unlock ZENO in the main window first.'); return; }
    stopSpeech(); setNote(''); setMedia([]); const pending = att; setAtt([]); setText('');
    const shown = msg + (pending.length ? '  📎 ' + pending.map(a => a.name).join(', ') : ''); const full = msg + pending.map(a => '\n\n' + a.context).join('');
    const history = msgsRef.current; setMsgs([...history, { role: 'user', content: shown }]); setBusy(true); abort.current = new AbortController();
    try {
      const r = await fetch('/api/chat', { method: 'POST', headers: H(t), signal: abort.current.signal, body: JSON.stringify({ messages: [...history.slice(-10).map(({ role, content }) => ({ role, content })), { role: 'user', content: full }] }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error); const fin = j.steps.find((s: Step) => s.type === 'final')?.text ?? '';
      setMsgs(m => [...m, { role: 'assistant', content: fin, steps: j.steps.filter((s: Step) => s.type !== 'final'), agent: j.agent?.name }]); speakNow(fin); showFiles(fin + '\n' + j.steps.map((s: Step) => s.text).join('\n')); refresh();
    } catch (e: any) { setMsgs(m => [...m, { role: 'assistant', content: e.name === 'AbortError' ? 'Stopped.' : 'Failed: ' + e.message }]); }
    setBusy(false);
  }
  async function attach(f?: File | null) {
    if (!f) return; const fd = new FormData(); fd.append('file', f); setNote('Uploading…');
    try { const r = await fetch('/api/upload', { method: 'POST', headers: { Authorization: 'Bearer ' + tokRef.current }, body: fd }); const j = await r.json(); if (!r.ok) throw new Error(j.error); setAtt(a => [...a, { name: j.name, context: j.context, kind: j.kind }].slice(-3)); setNote(''); } catch (e: any) { setNote('Attach failed: ' + e.message); }
  }
  async function mic() {
    if (rec && stopRec.current) { const blob = stopRec.current(); stopRec.current = null; setRec(false); setNote('Transcribing…');
      try { const r = await fetch('/api/voice', { method: 'POST', headers: { Authorization: 'Bearer ' + tokRef.current }, body: blob }); const j = await r.json(); if (!r.ok) throw new Error(j.error); setNote(''); if (j.text) send(j.text); else setNote('I did not hear anything.'); } catch (e: any) { setNote('Voice failed: ' + e.message); } return; }
    try { const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const ctx = new AudioContext(); const src = ctx.createMediaStreamSource(stream); const proc = ctx.createScriptProcessor(4096, 1, 1); const chunks: Float32Array[] = [];
      proc.onaudioprocess = e => chunks.push(new Float32Array(e.inputBuffer.getChannelData(0))); src.connect(proc); proc.connect(ctx.destination);
      stopRec.current = () => { proc.disconnect(); src.disconnect(); stream.getTracks().forEach(t => t.stop()); const rate = ctx.sampleRate; ctx.close(); return toWav(chunks, rate); }; setRec(true);
    } catch { setNote('Microphone is not available.'); }
  }
  async function setMode(m: string) { await fetch('/api/settings', { method: 'POST', headers: H(), body: JSON.stringify({ set: { ZENO_MODE: m } }) }); refresh(); }
  async function setModel(p: string) { await fetch('/api/settings', { method: 'POST', headers: H(), body: JSON.stringify({ set: { AI_PROVIDER: p } }) }); refresh(); }
  const provs = st ? Object.entries(st.providers).filter(([, v]: any) => v.configured) : [];
  const shownModel = st ? `${st.active} · ${st.model}` : '–';
  return <div className="tw">
    <div className="tw-head"><span className="tw-brand">ZENO</span>{rec && <span className="tw-mic"><i />MIC LIVE</span>}<span className="tw-sp" />
      <button title="Open full interface" onClick={() => window.zeno?.send('task:expand')}>⤢</button><button title="Minimize to background" onClick={() => window.zeno?.send('task:hide')}>—</button></div>
    {!tok ? <div className="tw-empty">Unlock ZENO in the main window (or enable “remember me”) to use the task window.</div> : <>
    <div className="tw-bar">{MODES.map(m => <button key={m} className={st?.mode === m ? 'on' : ''} onClick={() => setMode(m)} title={st?.modeInfo?.label}>{m.toUpperCase()}</button>)}
      <select aria-label="Model" value={st?.active || ''} onChange={e => setModel(e.target.value)}>{provs.length === 0 && <option value="">No brain configured</option>}{provs.map(([k, v]: any) => <option key={k} value={k}>{k} · {v.model}</option>)}</select></div>
    <div className="tw-stat"><span className={busy ? 'ok' : 'mu'}>{busy ? '● WORKING' : '○ READY'}</span><span className="mu">{busy && live ? `${live.agent} · step ${live.steps}/${live.max} · ${Math.round(live.ms / 1000)}s` : shownModel}</span></div>
    {busy && <div className="tw-prog"><div className="bar"><i style={{ width: (live?.progress ?? 5) + '%' }} /></div><div className="mu tw-last">{live?.last || 'Understanding the request…'}</div></div>}
    <div className="tw-log">{msgs.length === 0 && <div className="mu tw-hint">Try: “Create a 1-minute video about Karna” · “Research this topic” · “Build a website”.</div>}
      {msgs.map((m, i) => <div key={i} className={'tw-m ' + m.role}>{m.agent && <div className="tw-ag">{m.agent}</div>}
        {m.steps && m.steps.length > 0 && <details className="tw-steps"><summary>{m.steps.length} steps completed</summary>{m.steps.map((s, k) => <div key={k} className={'tw-s ' + s.type}>✓ {s.type === 'tool' ? s.tool + ' — ' : ''}{s.text.slice(0, 160)}</div>)}</details>}
        <div className="tw-b">{m.content}</div>{m.role === 'assistant' && <button className="tw-copy" onClick={() => navigator.clipboard.writeText(m.content)}>copy</button>}</div>)}
      {media.map((m, i) => <div key={i} className="tw-media">{m.video ? <video src={m.url} controls /> : <img src={m.url} alt="result" />}<a href={m.url} download={m.video ? 'zeno-video.mp4' : 'zeno-image.png'}>Save</a></div>)}<div ref={end} /></div>
    {note && <div className="tw-note">{note}</div>}
    {att.length > 0 && <div className="tw-att">{att.map((a, i) => <span key={i} className="tag">{a.kind === 'image' ? '🖼️' : '📎'} {a.name}<b onClick={() => setAtt(att.filter((_, k) => k !== i))}> ×</b></span>)}</div>}
    <form className="tw-in" onSubmit={e => { e.preventDefault(); send(); }}>
      <input ref={fileIn} type="file" hidden accept=".txt,.md,.csv,.json" onChange={e => { attach(e.target.files?.[0]); e.target.value = ''; }} /><input ref={imgIn} type="file" hidden accept=".png,.jpg,.jpeg,.webp" onChange={e => { attach(e.target.files?.[0]); e.target.value = ''; }} />
      <button type="button" title="Attach file" onClick={() => fileIn.current?.click()}>📎</button><button type="button" title="Attach image" onClick={() => imgIn.current?.click()}>🖼️</button>
      <button type="button" className={rec ? 'on' : ''} title="Voice input (click again to send)" onClick={mic}>{rec ? '■' : '🎤'}</button>
      <input value={text} onChange={e => setText(e.target.value)} placeholder="Tell ZENO what to do…" autoFocus />
      <button type="button" className={voice ? 'on' : ''} title="Spoken replies" onClick={() => { const v = !voice; setVoice(v); localStorage.setItem('taskVoice', v ? '1' : '0'); if (!v) stopSpeech(); }}>🔊</button>
      {busy ? <button type="button" className="danger" onClick={stopAll}>■ Stop</button> : <button>Send</button>}</form></>}
  </div>;
}
