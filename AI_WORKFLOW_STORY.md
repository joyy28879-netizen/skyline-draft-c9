# AI-Powered Engineering Workflow Story — Building Skyline Blitz in JetBrains WebStorm

> **Bonus Track Entry:** *Best AI-Powered Workflow Story* — Cloud9 × JetBrains: Sky's The Limit Hackathon 2026  
> **Project:** Skyline Blitz — Cloud9 Booth Reflex Arena (`skyline-draft-c9`)

---

## 1. The Workflow Philosophy: Spec-First + Inspection-Gated + Visually Verified

Most hackathon mini-games fail under live booth conditions for predictable reasons: tightly coupled canvas/DOM spaghetti code that cannot be unit-tested, external CDN libraries that hang on congested convention-center Wi-Fi, or subtle UI clipping at `1280×720` kiosk displays.

To ship a tournament-ready Cloud9 booth mini-game at hackathon speed **without compromising correctness**, we structured our **JetBrains WebStorm + Google Antigravity (Gemini AI Coding Agent) workflow** around four tight feedback loops:

1. **Decoupled Pure-Module Architecture First** — Separating deterministic simulation (`src/waves.js`, `src/engine.js`), cryptography/coding math (`src/qr_code.js`), and persistence (`src/leaderboard.js`) completely from DOM/Canvas rendering (`src/renderer.js`, `src/app.js`).
2. **WebStorm Static Inspection Gate (`.idea/inspectionProfiles/Project_Default.xml`)** — Using JSDoc type contracts and WebStorm's `JSUnresolvedReference`, `ES6UnusedImports`, `JSCheckFunctionSignatures`, and `EqualityComparisonWithCoercionJS` inspections alongside one-click `.idea/runConfigurations/` runners (`Dev_Server.xml` and `Test_Suite.xml`).
3. **Mathematical Self-Verification** — Asking our AI coding partner not just to *write* a zero-dependency ISO/IEC 18004 QR encoder, but to write an independent **BCH(15,5) + GF(256) Reed-Solomon syndrome decoder** in the test suite to mathematically prove every generated QR code scans back to the exact rival challenge URL.
4. **Automated Headless Chrome Visual QA Loop** — Capturing real `1280×720` screenshots from the running dev server and feeding every rendered PNG back into visual inspection to catch contrast, spacing, and state-transition bugs before shipping.

---

## 2. Concrete Wins Where AI + JetBrains Tooling Caught Real Bugs Early

### Catch #1: QR Code Payload Capacity Math Before Writing Code
Our initial design called for a lightweight Version 2 / Version 3 QR generator (`25×25` / `29×29`). During our AI-assisted specification review, we measured the actual byte length of a full GitHub Pages rival challenge URL:

```text
https://joyy28879-netizen.github.io/skyline-draft-c9/?seed=C9-BOOTH-20261204&rival=BLITZ_C9&target=102671
```

At **104 UTF-8 bytes**, a Version 3 Level L QR code (53-byte cap) would have overflowed at runtime! Catching that capacity mismatch upfront led us to implement full **auto-fitting ISO/IEC 18004 Versions 1–6** (including 2-block interleaved Version 6 up to 134 bytes) plus `verifyAndDecodeQrMatrix()` in `src/qr_code.js` — proven across 4 dedicated unit tests (`tests 16–19`) checking GF(256) syndromes and bit-flip detection.

### Catch #2: Decoupling the Simulation Engine Unlocked 160ms Regression Tests
With WebStorm's `Test Suite (node --test)` run configuration wired directly to `tests/run_tests.mjs`, every AI-generated change to gameplay balance (e.g., Overdrive bullet-time `0.55×` slow factor, 2-hit Aegis Shield crack vs. shatter scoring, Decoy Flashbang `+25 DISCIPLINE` evasion vs. `-150` hit penalty) ran through **22 automated assertions in ~160ms** without opening a browser.

### Catch #3: Headless Visual QA Caught 5 Real UI/Canvas Defects
Instead of assuming CSS and Canvas rendering "probably looked fine," we drove real seeded runs through headless Chrome at exact `1280×720` kiosk resolution and visually inspected every PNG frame. That single AI-assisted Visual QA pass caught and fixed **five subtle issues** that unit tests alone cannot see:

| Visual Defect Caught in Screenshot QA | Root Cause | Fix Applied |
| --- | --- | --- |
| Cracked Aegis `1 HP` text had low contrast during white hit-flash | White `#F8FAFC` text rendered on `#E0F7FF` flash fill | Dynamically switch HP label to midnight `#050a14` while `hitFlash > 0.1` (`src/renderer.js`) |
| `OVERDRIVE SWEEP +3,200!` blended into the white horizontal shockwave beam | Floating combat text used a subtle 1.5px shadow instead of an outline | Added a crisp `4.5px` midnight stroke halo (`rgba(4,9,20,0.94)`) around all floating callouts |
| `AVOID` caption under Decoy Flashbang touched its pulsing danger ring | `y = 34` sat on the outer ring radius (`29px`) | Moved micro-label down to `y = 39` for clean breathing room |
| Post-run toast overlapped the bottom Overdrive action bar, which still showed `2.6s` | `engine.overdriveRemaining` wasn't zeroed at `elapsedSec >= durationSec`, and `.toast` sat at `bottom: 18px` | Cleared `overdriveRemaining = 0` on `match_end`, displayed `MATCH COMPLETE`, and anchored `.toast` to `top: 62px` |
| Kiosk panel read `1 FAN RUNS` after toggling Kiosk Mode | `setKioskMode()` bypassed the singularization check used in `renderLeaderboard()` | Standardized `1 FAN RUN` vs `N FAN RUNS` formatting across both views |

---

## 3. JetBrains WebStorm Integration Highlights

Opening `skyline-draft-c9` in **JetBrains WebStorm** immediately activates:
- **Zero-config Run/Debug Profiles** (`.idea/runConfigurations/Dev_Server.xml` and `Test_Suite.xml`) — developers or Cloud9 booth engineers click **Run** to spin up the static server or inspect individual `node:test` results in the test tree.
- **Project-Scoped Strict JS Inspection Profile** (`.idea/inspectionProfiles/Project_Default.xml`) — enforces strict equality, catches unresolved references or unused ES imports, and validates JSDoc function signatures across every file in `src/`.
- **Zero External Bundler Overhead** — Pure native ES modules mean WebStorm's symbol navigation, refactoring (`Shift+F6`), and breakpoint debugging map 1:1 to browser runtime execution with no sourcemaps to break.

---

## 4. Measurable Outcome

- **0** third-party runtime dependencies (loads instantly on venue Wi-Fi or offline GitHub Pages cache)
- **22 / 22** automated `node --test` tests passing in **~160ms**
- **100%** mathematically verified ISO/IEC 18004 QR code encoding + round-trip decoding (Versions 2, 3, 5, and multi-block Version 6)
- **3** visually inspected `1280×720` gameplay/scouting screenshots + **1** verified `46.00s` `1280×720` H.264 walkthrough demo video (`demo.mp4`)
- **Zero** visual clipping or scroll overflow at `1280×720` desktop kiosk view while adapting cleanly to mobile touchscreens
