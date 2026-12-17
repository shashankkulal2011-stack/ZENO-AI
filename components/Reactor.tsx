'use client';
import { useEffect, useRef } from 'react';
export type RState = 'offline' | 'idle' | 'listening' | 'thinking' | 'processing' | 'speaking';
const RINGS: [number, string, number, number, number][] = [[188, '1 9', 90, 1, 1.5], [172, '60 40', 50, -1, 2], [150, '3 6', 70, 1, 1], [128, '110 30 40 30', 34, -1, 3], [104, '2 5', 46, 1, 1.5]];
export default function Reactor({ state, level, onClick }: { state: RState; level: { current: number }; onClick?: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null), core = useRef<SVGGElement>(null);
  useEffect(() => {
    let raf = 0, last = 0; const hist: number[] = Array(56).fill(0), c = cv.current, g = c?.getContext('2d');
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop); if (document.hidden || t - last < 40) return; last = t;
      if (state === 'speaking') level.current *= 0.86;
      const v = state === 'listening' || state === 'speaking' ? level.current : state === 'thinking' || state === 'processing' ? 0.22 + 0.12 * Math.sin(t / 170) : state === 'offline' ? 0 : 0.05 + 0.03 * Math.sin(t / 900);
      hist.push(v); hist.shift(); if (core.current) core.current.style.transform = `scale(${1 + v * 0.14})`;
      if (g && c) { g.clearRect(0, 0, c.width, c.height); g.strokeStyle = '#ffc247'; g.lineWidth = 2; g.shadowColor = '#ff8a1f'; g.shadowBlur = 8; g.beginPath();
        hist.forEach((h, i) => { const x = i / (hist.length - 1) * c.width, y = c.height / 2 + Math.sin(i * 0.9 + t / 130) * h * c.height * 0.46; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); }
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [state, level]);
  return <div className={'rx ' + state} onClick={onClick}>
    <svg viewBox="0 0 400 400" role="img" aria-label={'Zeno core: ' + state}>
      <defs>
        <radialGradient id="cg" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#fff6dc" /><stop offset=".35" stopColor="#ffc247" /><stop offset=".75" stopColor="#ff8a1f" /><stop offset="1" stopColor="#7a2d00" /></radialGradient>
        <linearGradient id="sw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#ff8a1f" stopOpacity="0" /><stop offset="1" stopColor="#ff8a1f" stopOpacity=".45" /></linearGradient>
      </defs>
      <circle cx="200" cy="200" r="196" fill="none" stroke="#ff8a1f" strokeOpacity=".18" />
      {RINGS.map(([r, d, dur, dir, w], i) => <circle key={i} className="ring" cx="200" cy="200" r={r} fill="none" stroke={i % 2 ? '#ffc247' : '#ff8a1f'} strokeWidth={w} strokeDasharray={d} strokeOpacity={i === 2 ? .5 : .85} style={{ ['--d' as any]: dur + 's', animationDirection: dir > 0 ? 'normal' : 'reverse' }} />)}
      <path className="ring sweep" d="M200 200 L200 30 A170 170 0 0 1 340 120 Z" fill="url(#sw)" style={{ ['--d' as any]: '7s' }} />
      <polygon className="ring" points="200,92 293,146 293,254 200,308 107,254 107,146" fill="none" stroke="#ffc247" strokeOpacity=".55" strokeWidth="1.5" style={{ ['--d' as any]: '40s' }} />
      {[0, 1, 2].map(i => <g key={i} className="ring" style={{ ['--d' as any]: 12 + i * 9 + 's', animationDirection: i % 2 ? 'reverse' : 'normal' }}>{[0, 1, 2, 3, 4].map(j => <circle key={j} cx="200" cy={200 - (120 + i * 22)} r="2.2" fill="#ffd27a" opacity={.4 + .12 * j} transform={`rotate(${j * 72 + i * 25} 200 200)`} />)}</g>)}
      <circle cx="200" cy="200" r="84" fill="#ff8a1f" opacity=".16" className="glow" />
      <g ref={core} className="coreg"><circle cx="200" cy="200" r="66" fill="url(#cg)" /><circle cx="200" cy="200" r="66" fill="none" stroke="#fff3cf" strokeOpacity=".6" /><circle cx="200" cy="200" r="30" fill="#fff6dc" opacity=".85" /></g>
    </svg>
    <canvas ref={cv} width={360} height={40} className="wave" aria-hidden="true" />
  </div>;
}
