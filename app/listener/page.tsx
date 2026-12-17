'use client';
// Hidden microphone listener. Runs ONLY while Wake word or Double-clap is enabled. Reports a visible "MIC LIVE" state to the desktop shell.
import { useEffect, useRef, useState } from 'react';
const { ClapDetector } = require('../../lib/clap');
declare global { interface Window { zeno?: any } }
function wav16k(chunks: Float32Array[], rate: number): Blob {
  const len = chunks.reduce((a, c) => a + c.length, 0), all = new Float32Array(len); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  const ratio = rate / 16000, cnt = Math.floor(len / ratio), pcm = new Int16Array(cnt);
  for (let i = 0; i < cnt; i++) { const s = Math.max(-1, Math.min(1, all[Math.floor(i * ratio)])); pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff; }
  const buf = new ArrayBuffer(44 + cnt * 2), v = new DataView(buf), w = (p: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(p + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + cnt * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, cnt * 2, true);
  new Int16Array(buf, 44).set(pcm); return new Blob([buf], { type: 'audio/wav' });
}
export default function Listener() {
  const [status, setStatus] = useState('starting'); const cfgRef = useRef<any>(null); const rt = useRef<any>({});
  const report = (active: boolean, what = '', engine = '') => { setStatus(active ? 'LIVE ' + what : 'off'); window.zeno?.send('mic:state', { active, what, engine }); };
  async function token() { return (await window.zeno?.getToken?.()) || sessionStorage.getItem('ut') || ''; }
  async function stop() { const r = rt.current; try { r.proc?.disconnect(); r.src?.disconnect(); r.ctx?.close(); r.stream?.getTracks().forEach((t: MediaStreamTrack) => t.stop()); } catch {} rt.current = {}; report(false); }
  async function start(cfg: any) {
    await stop(); if (!cfg.wake && !cfg.clap) return;
    const tok = await token(); if (!tok) { report(false); setTimeout(() => cfgRef.current && start(cfgRef.current), 5000); return; }
    let engine = 'none'; if (cfg.wake) { try { const r = await fetch('/api/wake', { headers: { Authorization: 'Bearer ' + tok } }); engine = (await r.json()).engine; } catch {} }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } }).catch(() => null);
    if (!stream) { report(false); return; }
    const ctx = new AudioContext(); const src = ctx.createMediaStreamSource(stream); const proc = ctx.createScriptProcessor(512, 1, 1); const mute = ctx.createGain(); mute.gain.value = 0; src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
    rt.current = { stream, ctx, src, proc }; const rate = ctx.sampleRate;
    const det = new ClapDetector({ sensitivity: cfg.sens, maxGapMs: cfg.gap });
    const whisperOn = cfg.wake && engine === 'whisper.cpp';
    // fallback engine (only works where the browser provides speech recognition)
    if (cfg.wake && !whisperOn) { const SR = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition; if (SR) { try { const r = new SR(); r.continuous = true; r.interimResults = false; r.lang = 'en-US';
      r.onresult = async (e: any) => { const t = e.results[e.results.length - 1][0].transcript; const { parse } = require('../../lib/voicecmd'); const c = parse(t); if (c) window.zeno?.send('cmd', c); };
      r.onerror = () => {}; r.onend = () => { if (rt.current.sr === r) try { r.start(); } catch {} }; rt.current.sr = r; r.start(); } catch {} } }
    report(true, [cfg.wake ? (whisperOn ? 'wake word' : 'wake word (engine missing: run Install-Voice.bat)') : '', cfg.clap ? 'double clap' : ''].filter(Boolean).join(' + '), engine);
    // frame loop: clap detector + simple voice-activity segmenter for the wake-word engine
    let vadFloor = 0.004, speaking = false, quiet = 0, loud = 0, seg: Float32Array[] = [], pre: Float32Array[] = [], segMs = 0, sending = false;
    proc.onaudioprocess = (ev) => {
      const x = ev.inputBuffer.getChannelData(0); let s = 0, z = 0; for (let i = 0; i < x.length; i++) { s += x[i] * x[i]; if (i && (x[i] >= 0) !== (x[i - 1] >= 0)) z++; }
      const rms = Math.sqrt(s / x.length), zcr = z / x.length, now = performance.now(), ms = x.length / rate * 1000;
      if (cfg.clap && det.feed({ rms, zcr }, now) === 'double') { window.zeno?.send('clap', {}); }
      if (!whisperOn) return;
      const copy = new Float32Array(x); const thr = Math.max(vadFloor * 3.5, 0.012);
      if (!speaking) { vadFloor = vadFloor * 0.995 + rms * 0.005; pre.push(copy); if (pre.length > 28) pre.shift(); if (rms > thr) { if (++loud >= 3) { speaking = true; seg = [...pre]; segMs = seg.length * ms; quiet = 0; } } else loud = 0; }
      else { seg.push(copy); segMs += ms; quiet = rms > thr * 0.7 ? 0 : quiet + ms;
        if ((quiet > 650 || segMs > 5500) && !sending) { speaking = false; loud = 0; const chunks = seg; seg = []; const dur = segMs; segMs = 0;
          if (dur > 700 && dur < 6500) { sending = true; fetch('/api/wake', { method: 'POST', headers: { Authorization: 'Bearer ' + tok }, body: wav16k(chunks, rate) }).then(r => r.json()).then(j => { if (j.cmd) window.zeno?.send('cmd', j); }).catch(() => {}).finally(() => { sending = false; }); } } }
    };
  }
  useEffect(() => {
    const off = window.zeno?.on('listener:config', (c: any) => { cfgRef.current = c; start(c); });
    const onEnd = () => { if (cfgRef.current) start(cfgRef.current); };   // recover if the device is unplugged
    return () => { off?.(); stop(); };
  }, []);
  return <div style={{ font: '12px sans-serif', padding: 8 }}>ZENO listener: {status}</div>;
}
