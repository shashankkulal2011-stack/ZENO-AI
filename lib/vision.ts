// On-demand camera/screen understanding. Frames are processed in memory only — never saved to disk.
const env = (k: string) => process.env[k] || '';
export async function describeFrame(base64jpeg: string, instruction: string) {
  const key = env('GEMINI_API_KEY'); if (!key) throw new Error('Add a Gemini key in Settings first — camera/screen understanding uses it.');
  if (base64jpeg.length > 8_000_000) throw new Error('Image too large.');
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${env('GEMINI_MODEL') || 'gemini-3.5-flash-lite'}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ parts: [{ text: instruction.slice(0, 300) }, { inline_data: { mime_type: 'image/jpeg', data: base64jpeg } }] }] }), signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`Vision request failed (${r.status}).`); const j = await r.json();
  return (j.candidates?.[0]?.content?.parts?.map((x: any) => x.text).join('') || '').trim() || "I couldn't make that out.";
}
