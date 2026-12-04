# Devpost Submission Packet — Skyline Blitz (Cloud9 × JetBrains Hackathon 2026)

## Project Metadata
- **Project Name:** Skyline Blitz — Cloud9 Booth Reflex Arena
- **Tagline (<= 60 chars):** 45s seeded Cloud9 booth reflex arena with live QR battles
- **Primary Category:** Category 3 — Event Mini Game
- **Bonus Track:** Best AI-Powered Workflow Story
- **Live Playable URL (GitHub Pages):** `https://joyy28879-netizen.github.io/skyline-draft-c9/`
- **GitHub Repository:** `https://github.com/joyy28879-netizen/skyline-draft-c9`
- **Demo Video (`1280×720` H.264, `46.00s`):** `https://raw.githubusercontent.com/joyy28879-netizen/skyline-draft-c9/main/demo.mp4`
- **Built With:** `javascript`, `html5-canvas`, `web-audio-api`, `jetbrains-webstorm`, `node.js`, `css3`, `github-pages`, `qr-code`

---

## Inspiration
Walk up to any Cloud9 live esports booth at LCS, VCT, or Fan Fest and you immediately feel the energy — and the practical bottleneck. Fans standing in line want an instant, adrenaline-pumping game they can play in under a minute without downloading an app, logging in, or reading a manual. Even better, friends in line want to battle on the *exact same* challenge fairly and walk away with a shareable esports Scouting Card showing their reflexes and rank.

We designed **Skyline Blitz — Cloud9 Booth Reflex Arena** specifically for Cloud9 live event booths: 45 seconds of pure tactical reflex action, deterministic tournament seeds, Booth Kiosk Mode for booth staff, and scannable on-screen QR codes that let any spectator challenge the booth leader directly on their phone.

---

## What It Does
- **45-Second Deterministic Seeded Reflex Loop:** Powered by an FNV-1a + `mulberry32` seeded PRNG (`src/waves.js`), every daily seed (`#C9-BOOTH-YYYYMMDD`) or custom 6-character booth match code generates the exact same 3-phase wave schedule (`Warmup Draft` → `Mid-Game Skirmish` → `Skyline Clutch`) across 3 tactical lanes.
- **4 Distinct Target Archetypes (100% Original Vector/Canvas Art):**
  - **Pulse Drone (Sky Blue):** Crisp single-tap reflex intercept (`+100 × multiplier`).
  - **Aegis Shield Core (Cyan Ring):** Dual-hit armored core — crack its rotating shield (`+60`), then shatter it (`+250 × multiplier`).
  - **Clutch Gold Orb (Amber):** High-speed bonus window (`+500 × multiplier` + snap-speed bonus).
  - **Decoy Flashbang (Crimson X):** Trigger-discipline test! Avoid hitting it to earn `+25 DISCIPLINE` and preserve your streak; hitting it triggers `-150`, breaks combo, and flashes the arena.
- **CLOUD9 OVERDRIVE (`SPACE` / Tap Overdrive):** At 100% charge, unleashes an instant lane-wide cyan shockwave (clearing hostiles and safely purging decoys!), activates **4 seconds of 0.55× bullet-time**, and doubles your score multiplier up to **8.0×**.
- **Pro-Esports Live Telemetry & Downloadable Scouting Card PNG:** Tracks **APM**, **Average & p95 Reaction Time (`ms`)**, **Accuracy %**, **Max Combo**, and **Rank Tiers (`IRON` → `SKYLINE PRO`)**. Players can export a `960×540` PNG Scouting Card with their stats and scannable QR code in one click.
- **Booth Kiosk Mode & Zero-Dependency ISO QR Challenge Engine:** Toggle `KIOSK MODE` to lock the booth seed, display a live spectator-queue QR code, track booth runs, and hit **`⚡ NEXT FAN RESET`** between attendees. Our pure-JS ISO/IEC 18004 QR encoder (`src/qr_code.js`) generates scannable QR codes encoding `?seed=<SEED>&rival=<TAG>&target=<SCORE>` so mobile players challenge the booth leader's exact wave pattern!
- **Procedural Web Audio Esports Sound Engine:** Zero audio asset files — synthesizes combo-scaled hit pings, shield cracks, clutch chimes, decoy buzzers, and Overdrive synth sweeps natively via Web Audio API.

---

## How We Built It (JetBrains WebStorm + AI-Powered Workflow)
We built Skyline Blitz as a **zero-dependency native ES module web app** inside **JetBrains WebStorm** (complete with `.idea/runConfigurations/` for one-click Dev Server & Test Suite execution and strict `.idea/inspectionProfiles/Project_Default.xml` inspections).
- **Decoupled Simulation:** `src/waves.js`, `src/engine.js`, `src/qr_code.js`, and `src/leaderboard.js` have zero DOM dependencies, enabling our 22-test `node --test` suite to verify gameplay state machines, reaction latency math, leaderboard persistence, and QR Reed-Solomon ECC in ~160ms.
- **Pure-JS ISO/IEC 18004 QR Code Engine:** Rather than pulling an external CDN script that could break on convention Wi-Fi, we implemented a full Byte-Mode QR generator (Versions 1–6 auto-fit up to 134 bytes) with GF(256) Reed-Solomon ECC, BCH(15,5) format bits, and 8-mask penalty scoring — plus an independent decoder/verifier in tests proving zero syndrome errors and exact URL round-tripping.
- **Visual QA Loop:** Using headless Chrome captures at `1280×720`, we inspected live gameplay, Overdrive action, and post-run Scouting Card states pixel by pixel, catching and fixing five real contrast/layout edge cases before finalizing the release.

Full details for the **Best AI-Powered Workflow Story** bonus prize are documented in [`AI_WORKFLOW_STORY.md`](./AI_WORKFLOW_STORY.md).

---

## Challenges We Ran Into
1. **QR Code Capacity for Full Rival URLs:** Initial Version 2/3 byte-mode capacity (32/53 bytes) was too small for full GitHub Pages challenge URLs (~100 bytes). We expanded the pure-JS QR engine through multi-block Version 6 (134 bytes) and verified every version mathematically with an automated Reed-Solomon syndrome checker.
2. **Zero-Overflow `1280×720` Kiosk Density:** Fitting live telemetry, a spacious 3-lane 60 FPS canvas, Overdrive bar, live Leaderboard, and scannable QR Kiosk panel on a single `1280×720` screen without scrollbars or overlap required careful grid proportions and iterative headless Visual QA.
3. **Readability During Peak Overdrive Visuals:** During Overdrive shockwave sweeps and shield hit-flashes, bright particles could obscure combat numbers. Adding dynamic midnight contrast swaps on cracked shields and dark stroke halos around floating combat text made every callout pop crisply.

---

## Accomplishments That We're Proud Of
- **Zero runtime dependencies & 100% original art/audio:** Loads instantaneously from static GitHub Pages with zero external fonts, sprites, sound files, or npm bundles.
- **22 / 22 automated tests passing in ~160ms**, including mathematical GF(256) Reed-Solomon and BCH(15,5) verification of live rival challenge QR codes.
- **Genuine live-event utility:** Booth Kiosk Mode, deterministic shared seeds, Rival Challenge banners, `BOOTH BENCHMARK` exhibition paces, and 1-click Scouting Card PNG export turn a fun mini-game into an end-to-end Cloud9 event booth activation.

---

## What We Learned
- Pairing **JetBrains WebStorm's static inspections** with **DOM-free simulation modules** and **visual screenshot QA** lets a small team build game-studio polish with zero regressions in a hackathon timeframe.
- Deterministic seeds transform casual booth mini-games into instant micro-tournaments where fans genuinely compete on skill rather than RNG luck.

---

## What's Next for Skyline Blitz
- Optional WebSocket / cloud booth leaderboard sync across multiple physical stations at large Cloud9 venues (while keeping zero-backend local mode as an automatic offline fallback).
- Daily global Cloud9 community seed brackets with shareable Pro Scouting Cards and seasonal cosmetic arena themes.
