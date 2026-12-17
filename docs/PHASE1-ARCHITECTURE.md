# ZENO — Phase 1: Inspection, Backup, Architecture Analysis

## What your ZENO is today
Next.js 14 + React 18 app, wrapped by Electron 33 (`electron/main.js` starts `next start` on port 3000 and opens a window).
Server code lives in `lib/` (27 modules), HTTP routes in `app/api/` (30 routes), UI in `app/page.tsx` (one 300-line screen), `components/SettingsPanel.tsx`.
Settings/keys are encrypted in `.data/`. Everything is protected by `ZENO_ACCESS_TOKEN` (16+ chars).

## Backup
- `zeno-ORIGINAL-BACKUP.zip` = your upload, byte-for-byte.
- Git history: commit 1 = original as uploaded; commit 2 = Phase 1 build fix. Roll back any time with `git checkout <commit>`.

## Test results (actually run, not assumed)
| Check | Result |
|---|---|
| `npm install` | OK (145 packages) |
| `next build` on ORIGINAL | **FAILED** - webpack tried to bundle native ONNX binaries pulled in by `kokoro-js` |
| `next build` after fix | OK, all 30 API routes + pages compile |
| Server boot, `/api/status`, `/api/agents` with token | OK (401 without token, as designed) |
| Electron window / tray / microphone | NOT testable here (no Windows desktop). Must be tested on your PC |

**The one fix applied** (`next.config.js`): mark `kokoro-js`, `onnxruntime-node`, `@huggingface/transformers`, `playwright`, `sharp` as server-external. No feature was changed.

## What already exists (will be kept and extended, not rebuilt)
- Brain: Gemini, Claude, OpenAI, Groq, OpenRouter, Ollama with automatic fallback (`lib/brain.ts`)
- Four modes Balance/Medium/Ultra/Max (`lib/orchestrator.ts`): differ in step budget, provider choice, and a verify pass (Max). Real, but still shallow - Phase 4 deepens it
- Agent loop with tools, approvals, cancel; 6 specialist agents; run tracking
- Video: stock-footage + Piper/Kokoro narration + FFmpeg + captions (NOT AI video generation)
- YouTube Data/Analytics API, upload, autopilot with limits
- Images via Gemini/OpenAI; Playwright browser control; GitHub repo checks; safe self-edit with backup + undo
- Tray icon, autostart, close-to-tray (only when "wake word" setting is on)

## Findings that affect the plan
1. **The current "Hey Zeno" almost certainly does not work in Electron.** It uses the browser Web Speech API, which in Electron needs Google keys Electron does not ship. Phase 3 replaces it with a local detector. (Please tell me if it works for you today.)
2. **Companion = 12 files + 4 API routes + 2 npm packages** (`three`, `@pixiv/three-vrm`), plus a second transparent window and a 700 ms polling timer in `main.js`. All removable cleanly in Phase 2; removing `three` also shrinks the app and RAM use.
3. **Everything is one big `page.tsx`** with very long lines. Adding 15 sections there would be unmaintainable. Phase 2 splits it into a sidebar + one file per section, without losing features.
4. `typescript.ignoreBuildErrors` is on, so type bugs are invisible. I will turn it on gradually.
5. Electron has `contextIsolation` on and no preload script. Floating window, tray controls, clap detection and computer control need a small, strict preload bridge (Phase 3).

## Requirement coverage (22 sections)
| # | Requirement | Status today | Phase |
|---|---|---|---|
| 1 | Remove companion | exists, to remove | 2 |
| 2 | Background, tray, voice commands, double-clap | tray/autostart partial; wake word unreliable; no clap | 3 |
| 3 | Floating task window | missing | 3 |
| 4-5 | Multi-model brain, 4 modes | partial | 4 |
| 6 | Codex workspace | self-edit only | 5 |
| 9 | Image Studio | API only, no UI | 6 |
| 7-8 | Video gen + editing | slideshow pipeline only | 7 |
| 10, 14 | Voice, notifications | Piper/Kokoro only | 8 |
| 11 | YouTube Studio | API + autopilot exist, no UI section | 9 |
| 13 | Website/App builder | missing | 10 |
| 12 | Game studio | missing | 11 |
| 17-18 | Agents, Repo Hub | exist in basic form | 12 |
| 15-16 | Computer control, self-dev | browser only; self-edit exists | 3/13 |
| 19 | 15-section UI | single screen | 2 onward |

## Honest limits for a 4 GB Lenovo L440 (no GPU)
- **Local LLM:** only ~1-3B quantized models (e.g. Qwen2.5-1.5B, Gemma-2B) and slowly. Real quality comes from free cloud tiers (Gemini, Groq, OpenRouter free models). One heavy thing at a time.
- **AI video (Wan, LTX, Hunyuan, CogVideo, FramePack, AnimateDiff) and image models (ComfyUI/SD):** cannot run on this laptop. They need a GPU with 8-24 GB VRAM. Plan: ZENO talks to a remote ComfyUI (a friend's PC, Google Colab, or a rented GPU) via a configurable URL, with pricing/limits shown. Without one, it uses free cloud image APIs, and the existing stock-footage pipeline.
- **Open-world AAA game:** not achievable by any tool on this hardware. Realistic: a small original Three.js/Godot prototype, expanded step by step.
- **Models combined are not smarter by default.** Routing (cheap model plans, strong model codes, another checks) saves cost and catches errors; it is not magic.

## Decisions I need from you before Phase 2 (defaults in bold)
1. Companion removal: delete the files completely (**yes**) or keep them in a `/removed` folder?
2. Wake-word engine: **sherpa-onnx keyword spotting (Node, ~50 MB RAM)** vs openWakeWord (needs Python). Which do you prefer? Either way "Hi ZENO" will be a custom phrase and needs testing on your microphone.
3. Do you have access to any GPU machine for image/video generation? (**No** = cloud APIs only)

## Next
Phase 2: remove companion, add sidebar + the 15 sections (empty ones clearly marked "coming in Phase N", never fake), rebuild chat (bubbles, streaming, code copy, regenerate, history, mode/model selector). Then build, run, test, commit.
