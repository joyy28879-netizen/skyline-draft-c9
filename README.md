# Skyline Blitz — Cloud9 Booth Reflex Arena

> **Built for Cloud9 × JetBrains: Sky's The Limit Hackathon 2026**
> **Primary Track:** Category 3 — Event Mini Game | **Bonus Track:** Best AI-Powered Workflow Story

**Play Live (Zero Install):** https://joyy28879-netizen.github.io/skyline-draft-c9/  
**Walkthrough Demo Video (`1280×720` H.264, `46.00s`):** [demo.mp4](./demo.mp4) (`https://raw.githubusercontent.com/joyy28879-netizen/skyline-draft-c9/main/demo.mp4`)  
**AI Engineering Story:** [AI_WORKFLOW_STORY.md](./AI_WORKFLOW_STORY.md)

---

## Why Skyline Blitz for Cloud9 Live Event Booths?

Live esports event booths (LCS, VCT, Major watch parties, Fan Fest) operate on **45-second queue cycles**:
- Attendees will not install native apps, create accounts, or sit through 5-minute tutorials.
- Randomized spawns make head-to-head booth tournaments unfair between friends standing side by side.
- When a fan walks away without a visual artifact or shareable rival link, booth engagement ends at the table.

**Skyline Blitz** solves all three with a **zero-dependency, 100% static browser reflex arena** engineered in **JetBrains WebStorm** that loads instantaneously on booth PCs, touch kiosks, and fans' smartphones.

---

## Live Screenshots

### 1. Live 3-Lane Reflex Arena & Rival Challenge HUD
![Live 3-Lane Reflex Arena](./docs/screenshots/01_booth_arena_live.png)

### 2. Cloud9 Overdrive (4s Bullet-Time, 2× Multiplier & Lane Sweep Shockwave)
![Cloud9 Overdrive Combo Action](./docs/screenshots/02_overdrive_combo_action.png)

### 3. Pro Scouting Card, Scannable Booth QR Challenge & Booth Kiosk Station
![Pro Scouting Card, QR Code & Booth Kiosk Mode](./docs/screenshots/03_scouting_card_qr_leaderboard.png)

---

## Core Gameplay & Booth Features

### 45-Second Deterministic Seeded Arena (`src/waves.js`, `src/engine.js`)
- **Deterministic Booth Seeds (`mulberry32` + FNV-1a):** Every daily seed (`#C9-BOOTH-YYYYMMDD`) or custom 6-character tournament code (`#C9K4M7`) generates the **exact same 45-second wave schedule** across 3 escalating phases (`Warmup Draft` → `Mid-Game Skirmish` → `Skyline Clutch`).
- **4 Distinct Esports Target Archetypes** (100% original geometric canvas vector art):
  1. **Pulse Drone** (`#00AEEF`) — Fast reflex intercept (`+100 × multiplier`, charges Overdrive).
  2. **Aegis Shield Core** (`#38BDF8`) — Armored 2-hit target: first tap cracks the rotating cyan shield (`+60`), second rapid tap shatters the core (`+250 × multiplier`).
  3. **Clutch Gold Orb** (`#F59E0B`) — High-speed bonus window (`+500 × multiplier` + snap reaction bonus).
  4. **Decoy Flashbang** (`#F43F5E`) — **DO NOT HIT!** Letting it pass safely awards `+25 DISCIPLINE` and preserves combo; hitting it deducts `-150`, resets combo, and triggers a tactical crimson flash penalty.
- **CLOUD9 OVERDRIVE (`SPACE` / Overdrive Button):** Charging 100% unleashes a lane-wide cyan shockwave (sweeping all active hostiles and safely purging decoys!), activates **4 seconds of 0.55× bullet-time**, and stacks a **2× score multiplier** on top of your combo multiplier (up to **8.0×**).

### Pro-Esports Telemetry & Downloadable Scouting Card (`src/renderer.js`)
- Tracks real-time **Score**, **Combo & Multiplier**, **Average & p95 Reaction Latency (`ms`)**, **Actions Per Minute (APM)**, **Accuracy %**, and **Rank Tiers** (`IRON` → `BRONZE` → `SILVER` → `GOLD` → `PLATINUM` → `DIAMOND` → `MASTER` → `SKYLINE PRO`).
- One-click **Export Scouting PNG** generates a crisp `960×540` esports Scouting Card PNG with the player's rank, 6 telemetry metrics, booth seed, rival outcome, and embedded scannable QR code.

### Booth Kiosk Mode, Live Leaderboard & Zero-Dependency ISO QR Engine (`src/qr_code.js`, `src/leaderboard.js`)
- **Booth Kiosk Mode (`KIOSK MODE` toggle or `K`):** Locks the tournament Booth Seed, surfaces an enlarged spectator-queue QR code, counts live fan runs logged at the station, and provides a 1-click **`⚡ NEXT FAN RESET`** button.
- **Pure-JS ISO/IEC 18004 QR Code Generator (`src/qr_code.js`):** Zero external libraries. Implements Byte Mode (Versions 1–6 auto-fit up to 134 bytes), GF(256) Reed-Solomon ECC, BCH(15,5) format bits, and 8-mask penalty evaluation to encode rival challenge links:
  ```
  https://joyy28879-netizen.github.io/skyline-draft-c9/?seed=C9-BOOTH-20261204&rival=BLITZ_C9&target=102671
  ```
- **Booth Leaderboard:** Persisted in `localStorage` with clearly labeled `BOOTH BENCHMARK` exhibition paces alongside live `PLAYER` runs, plus `ALL` vs `THIS SEED` filtering.

### Procedural Web Audio Esports Synthesizer (`src/audio.js`)
- Zero audio files to bundle or fail to load — synthesizes combo-scaled hit pings, metallic shield cracks, radiant clutch chimes, decoy error buzzers, and Overdrive stadium synth sweeps via native Web Audio API (with mute toggle and graceful headless fallback).

---

## Controls

| Action | Desktop Keyboard | Mouse / Mobile Touch |
| --- | --- | --- |
| Intercept Lane 1 / 2 / 3 | `A` / `S` / `D` or `1` / `2` / `3` | Tap directly on Lane 1 / 2 / 3 (or target) |
| Launch Run / Activate Overdrive | `SPACE` | Click Hero CTA / Overdrive Button |
| Quick Restart | `R` | `PLAY AGAIN` / `PLAY 45s` |
| Toggle Booth Kiosk Mode | `K` | `KIOSK MODE` top-bar pill |
| Toggle Procedural SFX | `M` | `SFX ON / OFF` top-bar pill |

---

## Quickstart & JetBrains WebStorm Setup

Zero `npm install` required — pure Node 20+ and native ES modules.

```bash
git clone https://github.com/joyy28879-netizen/skyline-draft-c9.git
cd skyline-draft-c9

# Run all 22 automated unit & integration tests (Node built-in test runner)
npm test

# Launch local static booth server (http://127.0.0.1:4173/)
npm run dev
```

### Opening in JetBrains WebStorm
This repository includes ready-to-run `.idea/` project configuration files:
- `.idea/runConfigurations/Dev_Server.xml` — One-click **Dev Server (Skyline Blitz)** launch on port `4173`.
- `.idea/runConfigurations/Test_Suite.xml` — One-click **Test Suite (`node --test`)** runner with inline pass/fail gutters.
- `.idea/inspectionProfiles/Project_Default.xml` — Strict ES6 JavaScript inspections (`JSUnresolvedReference`, `ES6UnusedImports`, `UnreachableCodeJS`, `EqualityComparisonWithCoercionJS`, `JSCheckFunctionSignatures`).

---

## Project Architecture

```text
skyline-draft-c9/
├── index.html                   # Single-row esports terminal & responsive mobile shell
├── styles.css                   # Zero-overflow 1280×720 desktop & mobile responsive theme
├── src/
│   ├── waves.js                 # FNV-1a + mulberry32 seeded PRNG & 3-phase wave generator
│   ├── engine.js                # Pure DOM-free 45s simulation, Overdrive, APM/p95 RT, Ranks
│   ├── qr_code.js               # Pure-JS ISO/IEC 18004 QR encoder + RS/BCH verifier
│   ├── leaderboard.js           # Persistent localStorage booth board & BOOTH BENCHMARK seeds
│   ├── renderer.js              # 60 FPS HiDPI Canvas 2D renderer & 960×540 Scouting PNG export
│   ├── audio.js                 # Zero-asset procedural Web Audio esports sound synthesizer
│   └── app.js                   # UI orchestration, Kiosk Mode, pointer/keyboard bindings
├── scripts/
│   └── dev-server.mjs           # Zero-dependency local HTTP server (/health + MIME + safety)
├── tests/
│   └── run_tests.mjs            # 22 automated tests (PRNG, gameplay, QR RS-ECC, HTTP server)
├── .idea/                       # JetBrains WebStorm module, run configs & inspection profile
├── docs/screenshots/            # Verified 1280×720 screenshots
├── demo.mp4                     # Verified 1280×720 H.264 walkthrough video (46.00s)
├── AI_WORKFLOW_STORY.md         # Bonus Track: AI-Powered JetBrains WebStorm workflow story
├── DEVPOST_SUBMISSION.md        # Devpost hackathon submission packet
└── LICENSE                      # MIT License
```

---

## Automated Verification (`22 / 22 PASS`)

Run `npm test` to verify:
- Seeded PRNG (`mulberry32`) determinism & wave schedule reproducibility across identical booth codes
- 3-phase speed/cadence escalation across the 45-second match clock
- All 4 target archetypes (Pulse Drone, 2-hit Aegis Shield crack & shatter, Clutch Gold Orb, Decoy hit penalty vs disciplined evasion)
- CLOUD9 OVERDRIVE activation, 4s bullet-time slow scale, 2× stacked multiplier, hostile sweep, and safe decoy purge
- Average & nearest-rank p95 reaction latency, APM, accuracy, and Rank Tier thresholds (`IRON` → `SKYLINE PRO`)
- GF(256) Reed-Solomon syndrome verification, single-bit corruption detection, BCH(15,5) format bits, and full matrix-to-string URL round-trip decoding across QR Versions 2, 3, 5, and multi-block Version 6
- Booth Leaderboard sorting tie-breakers, `BOOTH BENCHMARK` labeling, seed filtering, and persistence
- Local HTTP dev server health check, MIME headers, and path traversal guard

## License

MIT — see [LICENSE](./LICENSE). All artwork, canvas geometry, and synthesized Web Audio effects are 100% original.
