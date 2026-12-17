// Pure voice-command parser (no dependencies, unit-tested). Whisper often mishears "zeno", so close sounds are accepted.
const NAME = '(?:zeno|xeno|zino|zeeno|zenno|zenoh|jeno)';
function normalize(t) { return String(t || '').toLowerCase().replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim(); }
function parse(raw) {
  const t = normalize(raw); if (!t) return null;
  const has = new RegExp('\\b' + NAME + '\\b').test(t); if (!has) return null;
  const after = t.split(new RegExp('\\b' + NAME + '\\b')).slice(1).join(' ').trim();
  if (/^(disappear|hide|go away|vanish)\b/.test(after)) return { cmd: 'hide' };
  if (/^(open|show|appear)\b/.test(after)) return { cmd: 'open' };
  if (/^(stop|cancel|quiet|be quiet|shut up)\b/.test(after)) return { cmd: 'stop' };
  if (/^(sleep|go to sleep|goodnight)\b/.test(after)) return { cmd: 'sleep' };
  if (/^read (it|that|the message|my message)\b/.test(after)) return { cmd: 'read' };
  if (new RegExp('\\b(hi|hey|hello|ok|okay)\\s+' + NAME + '\\b').test(t)) { const rest = t.split(new RegExp('\\b(?:hi|hey|hello|ok|okay)\\s+' + NAME + '\\b')).slice(1).join(' ').trim(); return { cmd: 'wake', rest }; }
  return null;
}
module.exports = { parse, normalize };
