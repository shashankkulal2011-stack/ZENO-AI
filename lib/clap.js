// Acoustic double-clap detector. Pure logic (no browser APIs) so it can be unit-tested with synthetic audio.
// Feed it one frame (~10 ms) at a time: feed({ rms, zcr }, nowMs) -> 'double' | 'single' | null.
// A clap = sharp onset (rms jumps >= 3x the recent level), short (<= maxClapMs), noisy (high zero-crossing rate), well above the adaptive noise floor.
// Speech, music and door-slams-with-long-ring are rejected by the duration + zcr + onset-sharpness tests. A series of 3+ claps (applause) is rejected.
class ClapDetector {
  constructor(o = {}) { this.setOptions(o); this.reset(); }
  setOptions({ sensitivity = 5, maxGapMs = 700 } = {}) {
    this.sens = Math.min(10, Math.max(1, +sensitivity || 5)); this.maxGap = Math.min(1500, Math.max(250, +maxGapMs || 700));
    this.minGap = 110; this.maxClapMs = 160; this.cooldown = 1800; this.confirm = 380; this.ratio = 13 - this.sens; this.absMin = 0.024 - this.sens * 0.0017; this.minZcr = 0.10;
  }
  reset() { this.floor = 0.004; this.hist = [0, 0, 0]; this.ev = null; this.claps = []; this.lastTrig = -1e9; this.pending = null; this.suppressUntil = -1e9; }
  feed({ rms, zcr }, t) {
    const thr = Math.max(this.floor * this.ratio, this.absMin); const prev = Math.max(0.0008, (this.hist[0] + this.hist[1] + this.hist[2]) / 3);
    let out = null;
    if (this.pending !== null && t - this.pending >= this.confirm) { this.pending = null; this.lastTrig = t; this.claps = []; out = 'double'; }  // pair confirmed: no 3rd clap followed
    if (!this.ev) {
      if (rms > thr && rms > prev * 3) this.ev = { t0: t, peak: rms, zmax: zcr, zsum: zcr, n: 1 };
      else this.floor = Math.max(0.001, this.floor * 0.98 + rms * 0.02);   // learn background noise only when no event is running
    } else {
      this.ev.peak = Math.max(this.ev.peak, rms); this.ev.zmax = Math.max(this.ev.zmax, zcr); this.ev.zsum += zcr; this.ev.n++;
      const dur = t - this.ev.t0;
      if (rms < this.ev.peak * 0.35 || rms < thr * 0.6) { // event ended
        const zavg = this.ev.zsum / this.ev.n;
        if (dur <= this.maxClapMs && (zavg >= this.minZcr || this.ev.zmax >= this.minZcr * 2)) out = this._clap(this.ev.t0);
        this.ev = null;
      } else if (dur > this.maxClapMs) { this.ev = null; this.cool = t; } // too long: speech / music / noise, not a clap
    }
    this.hist = [this.hist[1], this.hist[2], rms];
    return out;
  }
  _clap(t) {
    if (t - this.lastTrig < this.cooldown) return null;
    if (this.pending !== null) { this.pending = null; this.suppressUntil = t + this.maxGap * 2; this.claps = [t]; return null; } // 3rd clap: applause, cancel
    if (t < this.suppressUntil) { this.suppressUntil = t + this.maxGap * 2; this.claps = [t]; return null; }
    this.claps = this.claps.filter(c => t - c < this.maxGap * 3); const n = this.claps.length;
    if (n >= 1) { const gap = t - this.claps[n - 1];
      if (gap < this.minGap) return null;                                  // echo of the same clap
      if (gap <= this.maxGap) { this.claps.push(t); this.pending = t; return null; }  // wait briefly to be sure it is exactly two
    }
    this.claps.push(t); return 'single';
  }
}
module.exports = { ClapDetector };
