const test = require('node:test'); const assert = require('node:assert');
const { parse } = require('../lib/voicecmd'); const { ClapDetector } = require('../lib/clap');
test('voice commands', () => {
  assert.deepStrictEqual(parse('Hi ZENO!'), { cmd: 'wake', rest: '' });
  assert.strictEqual(parse('Hey Zeno, make a video about Karna').rest, 'make a video about karna');
  assert.strictEqual(parse('ZENO, disappear.').cmd, 'hide'); assert.strictEqual(parse('Zeno open').cmd, 'open');
  assert.strictEqual(parse('zeno, stop').cmd, 'stop'); assert.strictEqual(parse('Zeno sleep').cmd, 'sleep');
  assert.strictEqual(parse('zeno read it').cmd, 'read'); assert.strictEqual(parse('hi xeno').cmd, 'wake');
  assert.strictEqual(parse('hello there how are you'), null); assert.strictEqual(parse('[BLANK_AUDIO]'), null); assert.strictEqual(parse('the zeno movie was good'), null);
});
// ---- synthetic audio: 10 ms frames ----
const noise = () => ({ rms: 0.003 + Math.random() * 0.002, zcr: 0.2 });
function run(events, sens = 5, gap = 700, total = 6000) {
  const d = new ClapDetector({ sensitivity: sens, maxGapMs: gap }); const res = [];
  for (let t = 0; t < total; t += 10) {
    let f = noise();
    for (const e of events) { const dt = t - e.t;
      if (e.type === 'clap' && dt >= 0 && dt < 60) f = { rms: [0.35, 0.22, 0.1, 0.05, 0.02, 0.012][Math.floor(dt / 10)], zcr: 0.35 };   // sharp, short, noisy
      if (e.type === 'speech' && dt >= 0 && dt < 600) f = { rms: 0.08 + 0.02 * Math.sin(dt / 40), zcr: 0.05 };                           // long, voiced, low zcr
      if (e.type === 'music' && dt >= 0 && dt < 1500) f = { rms: 0.05, zcr: 0.08 }; }
    const r = d.feed(f, t); if (r === 'double') res.push(t);
  } return res;
}
test('two claps 400ms apart trigger once', () => assert.strictEqual(run([{ t: 1000, type: 'clap' }, { t: 1400, type: 'clap' }]).length, 1));
test('one clap does not trigger', () => assert.strictEqual(run([{ t: 1000, type: 'clap' }]).length, 0));
test('claps too far apart do not trigger', () => assert.strictEqual(run([{ t: 1000, type: 'clap' }, { t: 2600, type: 'clap' }]).length, 0));
test('configurable interval: 1100ms works only with a 1200ms window', () => { const e = [{ t: 1000, type: 'clap' }, { t: 2100, type: 'clap' }]; assert.strictEqual(run(e, 5, 700).length, 0); assert.strictEqual(run(e, 5, 1200).length, 1); });
test('speech, music and loud talking never trigger', () => assert.strictEqual(run([{ t: 500, type: 'speech' }, { t: 1500, type: 'speech' }, { t: 2500, type: 'music' }]).length, 0));
test('applause (4 fast claps) is rejected', () => assert.strictEqual(run([0, 1, 2, 3].map(i => ({ t: 1000 + i * 350, type: 'clap' }))).length, 0));
test('cooldown: a second double within 1.8s is ignored', () => assert.strictEqual(run([{ t: 1000, type: 'clap' }, { t: 1300, type: 'clap' }, { t: 2200, type: 'clap' }, { t: 2500, type: 'clap' }]).length, 1));
test('quiet claps need higher sensitivity', () => {
  const quiet = (sens) => { const d = new ClapDetector({ sensitivity: sens }); let n = 0; for (let t = 0; t < 3000; t += 10) { let f = { rms: 0.003, zcr: 0.2 }; for (const s of [1000, 1400]) { const dt = t - s; if (dt >= 0 && dt < 30) f = { rms: [0.03, 0.015, 0.006][dt / 10], zcr: 0.35 }; } if (d.feed(f, t) === 'double') n++; } return n; };
  assert.strictEqual(quiet(2), 0); assert.strictEqual(quiet(9), 1);
});
