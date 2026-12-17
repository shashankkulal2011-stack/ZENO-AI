🤖 AI-Assisted Development

You can use any AI assistant to develop, customize, improve, or maintain ZENO AI.

Supported AI assistants include:

- ChatGPT
- Claude
- Google Gemini
- GitHub Copilot
- Other free or paid AI coding tools

Having a problem? You can share the error message, relevant code, or issue with an AI assistant and ask it to:

- Identify and explain the problem.
- Suggest or implement a fix.
- Add new features and improvements.
- Debug existing functionality.
- Optimize and improve the code.

You are free to use any AI tool, whether free or paid. You do not need to use a specific AI provider.

Important: Always review AI-generated code, test changes, and keep backups before modifying the project.
# ZENO — personal AI operating system (upgrade)

ZENO is a personal AI operating system. This public source archive excludes local secrets, build output, and previous Git history.

## Start (Windows 10)
1. Install Node.js LTS. 2. Double-click `Zeno.bat` (first run installs + builds, 2-5 min). 3. Set `ZENO_ACCESS_TOKEN` (16+ chars) in `.env.local`.
If you copy this over an older install: delete the old `.next` folder first so it rebuilds.

## What's new
- **Sidebar with 15 sections**: Home, AI Chat, Codex, Video, Image, YouTube, Game, Website, App, Research, Agents, Repository Hub, Files, Notifications, Settings.
- **Background mode**: tray icon, closes to tray, Exit in tray menu, Start with Windows (starts hidden), crash recovery (server auto-restart, window reload).
- **Floating task window** (`/task`): input, mic, mode + model selector, live progress, results, stop, minimize, expand, attachments, voice reply toggle.
- **Voice**: "Hi ZENO", "ZENO, disappear / open / stop / sleep / read it". Engine = whisper.cpp offline (run `Install-Voice.bat` once, ~80 MB). Only short speech snippets are transcribed.
- **Double-clap** (Settings → sensitivity + max gap; on/off switch). Rejects speech, music, single claps, applause (3+ claps).
- **Microphone is only opened while wake word or clap is ON.** A red "MIC LIVE" pill + tray tooltip show whenever it's in use.
- **Brain modes** (`lib/pipeline.ts`): Balance 1 pass · Medium plan+answer · Ultra +verification by a different brain if configured · MAX +parallel drafts (2+ brains) / merge / critique / final check. Results cached 15 min. Models are NOT run in parallel for every question, and combining models is not magic: it catches errors and saves cost.
- **Codex workspace**: projects, file tree, editor, guarded terminal (npm/npx/node/python/pip/git; shell operators + destructive programs blocked; every run asks approval), AI edits shown as a diff and applied only on your click, automatic backup of every overwritten file + rollback, git init/status/diff/commit, preview, zip download.
- **Website / App / Game builders**: AI writes a complete project, live preview inside ZENO, open in Codex, download. Game = small ORIGINAL Three.js prototype.
- Video Studio: storyboard with character-consistency description → scene images → existing FFmpeg producer. Image Studio: styles, variations, consistency. YouTube Studio: stats, monetization progress, strategist; normal mode never uploads.
- Notifications: from sources you connect (n8n etc.); text never shown/spoken until "ZENO, read it"; mute + per-app.

## Added in the second pass
- **ComfyUI bridge** (Settings → Computer & ComfyUI): point ZENO at ComfyUI on YOUR GPU machine. Text-to-image and image-to-image use built-in workflows; **video** uses your own workflow: in ComfyUI choose "Save (API Format)", paste it in Video Studio, and put {{prompt}} {{image}} {{seed}} {{width}} {{height}} {{frames}} where needed (works with Wan 2.1, LTX-Video, HunyuanVideo, CogVideoX, FramePack, AnimateDiff workflows). Cloud image APIs are the fallback.
- **Video production job** with real progress: understand script → plan scenes → images (one shared seed + character description for consistency) → AI clips (if configured) → camera movement (zoom/pan) → narration + captions → FFmpeg render → review/save. Never uploads. Hard cuts only; no automatic music/sound effects yet. If no voice engine is installed it renders silent and tells you.
- **Computer control** (OFF by default): open allowed apps/URLs, type, keys, mouse move/click, scroll, switch window, search files, create folders, run scripts you put in `.data\scripts`. Natural-language → plan → you approve the exact steps → runs → screenshot check. Stop button. No delete/send/purchase/security actions exist.
- **Self-development**: AI inspects its own code, edits a sandbox copy, runs syntax/type/unit tests, you approve, deploy goes to a new git branch with file backups, one-click rollback. Security files cannot be edited by the AI.

## Honest limits
- Electron tray/windows/microphone/whisper install and PowerShell computer control could not be run here (no Windows desktop). Server logic, guards, jobs, ComfyUI bridge and self-dev were tested against mocks; test on your PC with the checklist.
- AI video/diffusion run on YOUR GPU machine via ComfyUI, not on this 4 GB laptop. Quality depends on the models/workflows you install there.
- "Open-world AAA" is not achievable by any tool; the Game Studio makes a small original prototype to grow.
- Not integrated: OpenHands, Cline, Aider, LangGraph (the Codex agent, specialist agents and self-dev cover similar ground without the weight). Chat answers are not token-streamed.
- Notifications come only from sources you connect (cannot read WhatsApp etc. directly).
- Background removal / upscaling need dedicated ComfyUI workflows (not built in).

## Test checklist on your PC
1. Zeno.bat → app opens. Close the window → tray icon stays; tray → Exit quits.
2. Settings section → turn on Double-clap → red MIC LIVE pill appears → clap twice → task window opens; clap twice again → closes.
3. Run Install-Voice.bat → turn on Wake word → say "Hi ZENO".
4. Add a free Gemini or Groq key (Settings) → try each mode in the task window.
5. Website Builder → "a bakery website" → preview appears.
Run unit tests: `npm test`.
