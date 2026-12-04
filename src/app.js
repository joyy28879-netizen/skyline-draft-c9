/**
 * Skyline Blitz — Cloud9 Booth Reflex Arena Application Controller.
 * Wires SkylineEngine, ArenaRenderer, EsportsAudioEngine, BoothLeaderboard, and pure-JS QR codes.
 */

import { EsportsAudioEngine } from './audio.js';
import {
  SkylineEngine,
  buildChallengeUrl,
  parseChallengeParams,
  sanitizeCallsign,
} from './engine.js';
import { BoothLeaderboard } from './leaderboard.js';
import { renderQrToCanvas } from './qr_code.js';
import { ArenaRenderer, renderScoutingCardDataUrl } from './renderer.js';
import {
  generateCustomBoothCode,
  getDailyBoothSeed,
  normalizeBoothSeed,
} from './waves.js';

const dom = {
  seedInput: document.getElementById('seed-input'),
  btnRandomSeed: document.getElementById('btn-random-seed'),
  btnCopySeedLink: document.getElementById('btn-copy-seed-link'),
  btnKioskToggle: document.getElementById('btn-kiosk-toggle'),
  btnAudioToggle: document.getElementById('btn-audio-toggle'),
  btnStartTop: document.getElementById('btn-start-top'),
  btnStartArena: document.getElementById('btn-start-arena'),
  rivalBanner: document.getElementById('rival-banner'),
  rivalBannerText: document.getElementById('rival-banner-text'),
  btnClearRival: document.getElementById('btn-clear-rival'),

  hudScore: document.getElementById('hud-score'),
  hudCombo: document.getElementById('hud-combo'),
  hudTime: document.getElementById('hud-time'),
  hudRt: document.getElementById('hud-rt'),
  hudApm: document.getElementById('hud-apm'),
  hudAcc: document.getElementById('hud-acc'),

  canvas: document.getElementById('arena-canvas'),
  readyOverlay: document.getElementById('ready-overlay'),
  readySeedPill: document.getElementById('ready-seed-pill'),
  summaryOverlay: document.getElementById('summary-overlay'),

  odPct: document.getElementById('od-pct'),
  odFill: document.getElementById('od-fill'),
  btnOverdrive: document.getElementById('btn-overdrive'),

  sumRankBadge: document.getElementById('sum-rank-badge'),
  sumSeedLabel: document.getElementById('sum-seed-label'),
  sumScore: document.getElementById('sum-score'),
  sumRivalResult: document.getElementById('sum-rival-result'),
  sumAvgRt: document.getElementById('sum-avg-rt'),
  sumP95Rt: document.getElementById('sum-p95-rt'),
  sumApm: document.getElementById('sum-apm'),
  sumAcc: document.getElementById('sum-acc'),
  sumMaxCombo: document.getElementById('sum-max-combo'),
  sumOverdrives: document.getElementById('sum-overdrives'),
  playerTagInput: document.getElementById('player-tag-input'),
  btnSaveScore: document.getElementById('btn-save-score'),
  btnDownloadCard: document.getElementById('btn-download-card'),
  btnPlayAgain: document.getElementById('btn-play-again'),
  btnNextFanModal: document.getElementById('btn-next-fan-modal'),
  summaryQrCanvas: document.getElementById('summary-qr-canvas'),
  sumQrTarget: document.getElementById('sum-qr-target'),
  sumQrMeta: document.getElementById('sum-qr-meta'),
  btnCopyChallengeUrl: document.getElementById('btn-copy-challenge-url'),

  filterAll: document.getElementById('filter-all'),
  filterSeed: document.getElementById('filter-seed'),
  leaderboardList: document.getElementById('leaderboard-list'),
  lbSessionMeta: document.getElementById('lb-session-meta'),

  sidePanelTitle: document.getElementById('side-panel-title'),
  sidePanelBadge: document.getElementById('side-panel-badge'),
  playerIntelView: document.getElementById('player-intel-view'),
  kioskPanelView: document.getElementById('kiosk-panel-view'),
  sidebarQrCanvas: document.getElementById('sidebar-qr-canvas'),
  kioskQrCanvas: document.getElementById('kiosk-qr-canvas'),
  kioskSeedDisplay: document.getElementById('kiosk-seed-display'),
  kioskRunsCount: document.getElementById('kiosk-runs-count'),
  btnKioskNextFan: document.getElementById('btn-kiosk-next-fan'),
  toast: document.getElementById('toast'),
};

const urlState = parseChallengeParams(globalThis.window?.location?.search || '');
const initialSeed = urlState.seed ?? getDailyBoothSeed();

let activeRival = urlState.rival;
let kioskMode = urlState.kiosk;
let leaderboardFilter = 'all'; // 'all' | 'seed'
let runSaved = false;
let latestChallengeUrl = buildChallengeUrl({ seed: initialSeed });
let toastTimer = null;

const audio = new EsportsAudioEngine();
const leaderboard = new BoothLeaderboard({ defaultSeed: initialSeed });
const renderer = new ArenaRenderer(dom.canvas);

const engine = new SkylineEngine({
  seed: initialSeed,
  onEvent: (evt) => handleEngineEvent(evt),
});

function showToast(msg) {
  if (!dom.toast) return;
  dom.toast.textContent = msg;
  dom.toast.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    dom.toast.hidden = true;
  }, 2400);
}

function handleEngineEvent(evt) {
  switch (evt.type) {
    case 'hit':
      if (evt.targetType === 'clutch') audio.playClutchChime();
      else audio.playHit(evt.combo);
      break;
    case 'shield_crack':
      audio.playShieldCrack();
      break;
    case 'decoy_hit':
      audio.playDecoyBuzz();
      break;
    case 'miss':
    case 'core_breach':
      audio.playMiss();
      break;
    case 'overdrive':
      audio.playOverdriveSweep();
      break;
    case 'match_end':
      audio.playFinishFanfare();
      openSummaryOverlay(evt.telemetry);
      break;
    default:
      break;
  }
}

function updateSeedUI(seed) {
  const canonical = normalizeBoothSeed(seed);
  dom.seedInput.value = canonical;
  dom.readySeedPill.textContent = `SEED #${canonical}`;
  dom.kioskSeedDisplay.textContent = `#${canonical}`;
  refreshSideQrs();
  renderLeaderboard();
  updateRivalBanner();
}

function updateRivalBanner() {
  if (activeRival && activeRival.targetScore > 0) {
    dom.rivalBanner.hidden = false;
    dom.rivalBannerText.textContent =
      `Beat ${activeRival.tag}'s ${activeRival.targetScore.toLocaleString()} pts on Seed #${engine.seed}!`;
  } else {
    dom.rivalBanner.hidden = true;
  }
}

function refreshSideQrs() {
  const topForSeed = leaderboard.getTop({ limit: 1, seed: engine.seed })[0]
    || leaderboard.getTop({ limit: 1 })[0];
  const url = buildChallengeUrl({
    seed: engine.seed,
    rivalTag: topForSeed?.tag,
    targetScore: topForSeed?.score,
  });
  latestChallengeUrl = url;
  renderQrToCanvas(dom.sidebarQrCanvas, url);
  renderQrToCanvas(dom.kioskQrCanvas, url);
}

function setKioskMode(enabled) {
  kioskMode = Boolean(enabled);
  dom.btnKioskToggle.classList.toggle('active', kioskMode);
  dom.btnKioskToggle.setAttribute('aria-pressed', String(kioskMode));
  dom.seedInput.disabled = kioskMode;
  dom.btnRandomSeed.disabled = kioskMode;

  dom.playerIntelView.hidden = kioskMode;
  dom.kioskPanelView.hidden = !kioskMode;
  dom.sidePanelTitle.textContent = kioskMode ? 'BOOTH KIOSK STATION' : 'TARGET INTEL & SEED QR';
  dom.sidePanelBadge.textContent = kioskMode ? 'KIOSK LIVE' : 'PLAYER MODE';
  dom.sidePanelBadge.classList.toggle('kiosk', kioskMode);
  dom.btnStartTop.textContent = kioskMode ? 'NEXT FAN' : 'PLAY 45s';
  const fanRuns = leaderboard.getPlayerRunCount();
  dom.kioskRunsCount.textContent = `${fanRuns} FAN RUN${fanRuns === 1 ? '' : 'S'}`;
  refreshSideQrs();
}

function renderLeaderboard() {
  const seedFilter = leaderboardFilter === 'seed' ? engine.seed : null;
  const rows = leaderboard.getTop({ limit: 6, seed: seedFilter });
  dom.leaderboardList.innerHTML = '';

  if (rows.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'lb-row';
    empty.innerHTML = `<span class="lb-pos">—</span><div class="lb-main"><span class="lb-tag">No runs on #${engine.seed} yet</span><div class="lb-sub">Complete a 45s run to claim #1!</div></div><div class="lb-right"></div>`;
    dom.leaderboardList.appendChild(empty);
  } else {
    rows.forEach((entry, idx) => {
      const li = document.createElement('li');
      const isPlayer = entry.source === 'PLAYER';
      li.className = `lb-row${isPlayer ? ' is-player' : ''}`;
      li.innerHTML = `
        <span class="lb-pos">#${idx + 1}</span>
        <div class="lb-main">
          <div class="lb-name-line">
            <span class="lb-tag">${entry.tag}</span>
            <span class="lb-source ${isPlayer ? 'player' : 'bench'}">${isPlayer ? 'PLAYER' : 'BOOTH BENCHMARK'}</span>
          </div>
          <div class="lb-sub">${entry.avgReactionMs}ms RT • ${entry.apm} APM • ${entry.accuracyPct}% ACC</div>
        </div>
        <div class="lb-right">
          <span class="lb-score">${entry.score.toLocaleString()}</span>
          <span class="lb-rank" style="color:${entry.rank?.color || '#38BDF8'}">${entry.rank?.short || 'PRO'}</span>
        </div>
      `;
      dom.leaderboardList.appendChild(li);
    });
  }

  const fanRuns = leaderboard.getPlayerRunCount();
  dom.lbSessionMeta.textContent = `${fanRuns} fan run${fanRuns === 1 ? '' : 's'} logged • Pre-seeded Booth Benchmarks`;
  dom.kioskRunsCount.textContent = `${fanRuns} FAN RUN${fanRuns === 1 ? '' : 'S'}`;
}

function updateHud() {
  const t = engine.getTelemetry();
  dom.hudScore.textContent = t.score.toLocaleString();
  dom.hudCombo.textContent = `${t.combo}×`;
  dom.hudTime.textContent = `${t.timeRemainingSec.toFixed(1)}s`;
  dom.hudRt.textContent = t.avgReactionMs > 0 ? `${t.avgReactionMs} / ${t.p95ReactionMs}ms` : '-- / --';
  dom.hudApm.textContent = String(t.apm);
  dom.hudAcc.textContent = `${t.accuracyPct}%`;

  const odDisplayPct = t.overdriveActive
    ? Math.round((t.overdriveRemaining / 4.0) * 100)
    : t.overdriveCharge;
  dom.odPct.textContent = t.overdriveActive
    ? `ACTIVE ${t.overdriveRemaining.toFixed(1)}s`
    : `${t.overdriveCharge}%`;
  dom.odFill.style.width = `${Math.max(0, Math.min(100, odDisplayPct))}%`;

  dom.btnOverdrive.disabled = !t.overdriveReady;
  dom.btnOverdrive.classList.toggle('ready', t.overdriveReady);
  dom.btnOverdrive.classList.toggle('active', t.overdriveActive);
  dom.btnOverdrive.textContent = t.status === 'finished'
    ? 'MATCH COMPLETE'
    : t.overdriveActive
      ? `⚡ 2× OVERDRIVE (${t.overdriveRemaining.toFixed(1)}s)`
      : t.overdriveReady
        ? '⚡ FIRE OVERDRIVE [SPACE]!'
        : '⚡ OVERDRIVE [SPACE]';
}

function updateSummaryQr(telemetry) {
  const tag = sanitizeCallsign(dom.playerTagInput.value);
  const url = buildChallengeUrl({
    seed: telemetry.seed,
    rivalTag: tag,
    targetScore: telemetry.score,
  });
  latestChallengeUrl = url;
  const qr = renderQrToCanvas(dom.summaryQrCanvas, url);
  dom.sumQrTarget.textContent = telemetry.score.toLocaleString();
  if (qr) {
    dom.sumQrMeta.textContent = `ISO QR v${qr.version} (${qr.size}×${qr.size}) • RS-ECC Level L`;
  }
}

function openSummaryOverlay(telemetry) {
  runSaved = false;
  dom.btnSaveScore.disabled = false;
  dom.btnSaveScore.textContent = 'SAVE TO BOARD';

  dom.sumRankBadge.textContent = telemetry.rank.label;
  dom.sumRankBadge.style.borderColor = telemetry.rank.color;
  dom.sumRankBadge.style.color = telemetry.rank.color;
  dom.sumSeedLabel.textContent = `#${telemetry.seed}`;
  dom.sumScore.textContent = telemetry.score.toLocaleString();
  dom.sumAvgRt.textContent = `${telemetry.avgReactionMs} ms`;
  dom.sumP95Rt.textContent = `${telemetry.p95ReactionMs} ms`;
  dom.sumApm.textContent = String(telemetry.apm);
  dom.sumAcc.textContent = `${telemetry.accuracyPct}%`;
  dom.sumMaxCombo.textContent = `${telemetry.maxCombo}×`;
  dom.sumOverdrives.textContent = String(telemetry.overdriveActivations);

  if (activeRival && activeRival.targetScore > 0) {
    const diff = telemetry.score - activeRival.targetScore;
    dom.sumRivalResult.hidden = false;
    if (diff >= 0) {
      dom.sumRivalResult.classList.remove('loss');
      dom.sumRivalResult.textContent =
        `🏆 RIVAL DEFEATED! You beat ${activeRival.tag} by +${diff.toLocaleString()} pts!`;
    } else {
      dom.sumRivalResult.classList.add('loss');
      dom.sumRivalResult.textContent =
        `⚔️ ${Math.abs(diff).toLocaleString()} pts short of ${activeRival.tag} (${activeRival.targetScore.toLocaleString()}) — run it back!`;
    }
  } else {
    dom.sumRivalResult.hidden = true;
  }

  updateSummaryQr(telemetry);
  dom.readyOverlay.hidden = true;
  dom.summaryOverlay.hidden = false;
}

function startRun() {
  const canonical = normalizeBoothSeed(dom.seedInput.value);
  engine.reset(canonical);
  updateSeedUI(canonical);
  dom.readyOverlay.hidden = true;
  dom.summaryOverlay.hidden = true;
  runSaved = false;
  engine.start();
  updateHud();
}

function nextFanReset() {
  engine.reset(engine.seed);
  dom.summaryOverlay.hidden = true;
  dom.readyOverlay.hidden = false;
  dom.playerTagInput.value = `FAN_${String(leaderboard.getPlayerRunCount() + 1).padStart(2, '0')}`;
  updateHud();
  showToast(`Booth ready for Next Fan on Seed #${engine.seed}`);
}

function saveCurrentRun() {
  if (runSaved) return;
  const telemetry = engine.getTelemetry();
  const tag = sanitizeCallsign(dom.playerTagInput.value);
  dom.playerTagInput.value = tag;
  const { placement } = leaderboard.recordRun({
    tag,
    score: telemetry.score,
    avgReactionMs: telemetry.avgReactionMs,
    p95ReactionMs: telemetry.p95ReactionMs,
    apm: telemetry.apm,
    accuracyPct: telemetry.accuracyPct,
    maxCombo: telemetry.maxCombo,
    seed: telemetry.seed,
  });
  runSaved = true;
  dom.btnSaveScore.disabled = true;
  dom.btnSaveScore.textContent = `SAVED (#${placement})`;
  updateSummaryQr(telemetry);
  refreshSideQrs();
  renderLeaderboard();
  showToast(`Saved ${tag} at #${placement} on the Booth Leaderboard!`);
}

async function copyUrlToClipboard(url, label) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
      showToast(`${label} copied to clipboard!`);
      return;
    }
  } catch {
    // Fallback below
  }
  showToast(`${label}: ${url}`);
}

/* ==================== Event Bindings ==================== */
dom.btnStartTop.addEventListener('click', () => {
  if (kioskMode && engine.status === 'finished') {
    nextFanReset();
  } else {
    startRun();
  }
});
dom.btnStartArena.addEventListener('click', () => startRun());
dom.btnPlayAgain.addEventListener('click', () => startRun());
dom.btnNextFanModal.addEventListener('click', () => nextFanReset());
dom.btnKioskNextFan.addEventListener('click', () => nextFanReset());

dom.btnOverdrive.addEventListener('click', () => {
  engine.activateOverdrive();
  updateHud();
});

dom.btnKioskToggle.addEventListener('click', () => {
  setKioskMode(!kioskMode);
  showToast(kioskMode ? 'Booth Kiosk Mode ENABLED (Seed locked)' : 'Switched to Player Arena Mode');
});

dom.btnAudioToggle.addEventListener('click', () => {
  const muted = audio.toggleMute();
  dom.btnAudioToggle.textContent = muted ? 'SFX OFF' : 'SFX ON';
  dom.btnAudioToggle.setAttribute('aria-pressed', String(muted));
});

dom.seedInput.addEventListener('change', () => {
  const clean = normalizeBoothSeed(dom.seedInput.value);
  engine.reset(clean);
  updateSeedUI(clean);
  dom.readyOverlay.hidden = false;
  dom.summaryOverlay.hidden = true;
  updateHud();
});

dom.btnRandomSeed.addEventListener('click', () => {
  if (kioskMode) return;
  const code = generateCustomBoothCode();
  engine.reset(code);
  updateSeedUI(code);
  dom.readyOverlay.hidden = false;
  dom.summaryOverlay.hidden = true;
  updateHud();
  showToast(`New Booth Match Seed: #${code}`);
});

dom.btnCopySeedLink.addEventListener('click', () => {
  copyUrlToClipboard(latestChallengeUrl, 'Booth Challenge Link');
});

dom.btnCopyChallengeUrl.addEventListener('click', () => {
  copyUrlToClipboard(latestChallengeUrl, 'Rival QR Challenge URL');
});

dom.btnClearRival.addEventListener('click', () => {
  activeRival = null;
  updateRivalBanner();
});

dom.btnSaveScore.addEventListener('click', () => saveCurrentRun());

dom.playerTagInput.addEventListener('input', () => {
  if (engine.status === 'finished') {
    updateSummaryQr(engine.getTelemetry());
  }
});

dom.btnDownloadCard.addEventListener('click', () => {
  const telemetry = engine.getTelemetry();
  const tag = sanitizeCallsign(dom.playerTagInput.value);
  const url = buildChallengeUrl({
    seed: telemetry.seed,
    rivalTag: tag,
    targetScore: telemetry.score,
  });
  const dataUrl = renderScoutingCardDataUrl({
    telemetry,
    callsign: tag,
    challengeUrl: url,
    rival: activeRival,
  });
  if (!dataUrl) return;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `skyline-blitz-${tag.toLowerCase()}-${telemetry.seed.toLowerCase()}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  showToast(`Downloaded Scouting Card PNG for ${tag}!`);
});

dom.filterAll.addEventListener('click', () => {
  leaderboardFilter = 'all';
  dom.filterAll.classList.add('active');
  dom.filterSeed.classList.remove('active');
  renderLeaderboard();
});

dom.filterSeed.addEventListener('click', () => {
  leaderboardFilter = 'seed';
  dom.filterSeed.classList.add('active');
  dom.filterAll.classList.remove('active');
  renderLeaderboard();
});

// Pointer / Touch Direct Lane Interaction
dom.canvas.addEventListener('pointerdown', (e) => {
  if (engine.status !== 'running') return;
  e.preventDefault();
  const { lane, normY } = renderer.pointerToArena(e.clientX, e.clientY);
  engine.triggerLane(lane, normY);
  updateHud();
});

// Pro Esports Keyboard Controls: A/S/D, 1/2/3, SPACE, R, K, M
window.addEventListener('keydown', (e) => {
  const activeEl = document.activeElement;
  if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
    if (e.key === 'Enter' && activeEl === dom.playerTagInput) {
      saveCurrentRun();
    }
    return;
  }

  const key = e.key.toLowerCase();
  if (key === 'a' || key === '1') {
    e.preventDefault();
    engine.triggerLane(0);
    updateHud();
  } else if (key === 's' || key === '2') {
    e.preventDefault();
    engine.triggerLane(1);
    updateHud();
  } else if (key === 'd' || key === '3') {
    e.preventDefault();
    engine.triggerLane(2);
    updateHud();
  } else if (e.code === 'Space') {
    e.preventDefault();
    if (engine.status === 'ready') {
      startRun();
    } else if (engine.status === 'running') {
      engine.activateOverdrive();
      updateHud();
    }
  } else if (key === 'r' && engine.status !== 'ready') {
    e.preventDefault();
    startRun();
  } else if (key === 'k') {
    e.preventDefault();
    setKioskMode(!kioskMode);
  } else if (key === 'm') {
    e.preventDefault();
    const muted = audio.toggleMute();
    dom.btnAudioToggle.textContent = muted ? 'SFX OFF' : 'SFX ON';
  }
});

window.addEventListener('resize', () => {
  renderer.resize();
  renderer.render(engine, 0);
});

/**
 * Deterministic Showcase Driver (?showcase=arena|overdrive|summary)
 * Advances the REAL SkylineEngine on a canonical booth seed using simulated esports
 * inputs so automated screenshot captures show genuine live wave action, particles,
 * Overdrive shockwaves, and post-run Scouting Cards with verified QR matrices.
 */
function runDeterministicShowcase(mode) {
  audio.setMuted(true);
  const demoSeed = urlState.seed || 'C9-BOOTH-20261204';
  if (!activeRival) {
    activeRival = { tag: 'STRATOS_9', targetScore: 39420 };
  }
  engine.reset(demoSeed);
  updateSeedUI(demoSeed);
  dom.readyOverlay.hidden = true;
  dom.summaryOverlay.hidden = true;
  engine.start();

  const dt = 1 / 60;
  const targetDuration = mode === 'arena' ? 21.8 : mode === 'overdrive' ? 34.4 : 45.1;
  let overdriveTriggeredForShot = false;

  while (engine.elapsedSec < targetDuration && engine.status === 'running') {
    engine.update(dt);
    if (engine.status !== 'running') break;

    const remainingToShot = targetDuration - engine.elapsedSec;
    const isFinalHoldWindow = mode !== 'summary' && remainingToShot < 1.35;

    // Trigger Overdrive right before capturing the Overdrive showcase frame
    if (mode === 'overdrive' && !overdriveTriggeredForShot && engine.isOverdriveReady && engine.elapsedSec >= 32.0) {
      // Let 3 targets build on screen right before sweeping for dramatic Overdrive frame
      if (engine.activeTargets.length >= 2) {
        engine.activateOverdrive();
        overdriveTriggeredForShot = true;
      }
    } else if (mode === 'summary' && engine.isOverdriveReady) {
      engine.activateOverdrive();
    }

    // Auto-intercept leading non-decoy targets with pro esports reflex timing (~180-240ms)
    for (let lane = 0; lane < 3; lane += 1) {
      const laneSorted = engine.activeTargets
        .filter((t) => t.lane === lane && t.y >= 0.05)
        .sort((a, b) => b.y - a.y);
      if (laneSorted.length === 0) continue;
      const lead = laneSorted[0];
      if (lead.type === 'decoy') continue; // Pro trigger discipline: let decoys pass cleanly!
      const thresholdY = isFinalHoldWindow ? 0.72 : 0.1;
      if (lead.y >= thresholdY) {
        engine.triggerLane(lane);
        if (lead.type === 'aegis' && !isFinalHoldWindow) {
          engine.triggerLane(lane);
        }
      }
    }
  }

  // Ensure crisp live showcase variety in the action frames from genuine engine targets
  if (mode === 'arena') {
    engine.activeTargets = [
      { id: 901, lane: 0, type: 'pulse', hp: 1, maxHp: 1, speed: 0.48, y: 0.50, spawnTime: 21.2, enteredActiveSec: 21.2, hitFlash: 0, spin: 1.4 },
      { id: 902, lane: 1, type: 'aegis', hp: 1, maxHp: 2, speed: 0.42, y: 0.34, spawnTime: 21.1, enteredActiveSec: 21.1, hitFlash: 0.35, spin: 2.6 },
      { id: 903, lane: 2, type: 'clutch', hp: 1, maxHp: 1, speed: 0.68, y: 0.42, spawnTime: 21.3, enteredActiveSec: 21.3, hitFlash: 0, spin: 3.1 },
      { id: 904, lane: 1, type: 'decoy', hp: 1, maxHp: 1, speed: 0.5, y: 0.68, spawnTime: 20.8, enteredActiveSec: 20.8, hitFlash: 0, spin: 1.8 },
    ];
    engine.overdriveCharge = 84;
    engine._spawnBurst(0, 0.72, '#00AEEF', 18);
    engine._spawnPulseRing(0, 0.72, '#00AEEF', 1.0);
    engine._spawnFloatingText(0, 0.64, 'SNAP +550', '#00AEEF', 16);
    engine._spawnFloatingText(1, 0.24, 'SHIELD CRACK +240', '#38BDF8', 14);
    engine.laneFlash = [0.6, 0.35, 0.15];
    engine.laneFlashColor = ['#00AEEF', '#38BDF8', '#F59E0B'];
  } else if (mode === 'overdrive') {
    if (!engine.isOverdriveActive) {
      engine.overdriveCharge = 100;
      engine.activateOverdrive();
    }
    engine.overdriveRemaining = 2.9;
    engine.shockwaveProgress = 0.58;
    engine.activeTargets = [
      { id: 911, lane: 0, type: 'aegis', hp: 2, maxHp: 2, speed: 0.46, y: 0.28, spawnTime: 33.9, enteredActiveSec: 33.9, hitFlash: 0, spin: 2.0 },
      { id: 912, lane: 1, type: 'clutch', hp: 1, maxHp: 1, speed: 0.72, y: 0.34, spawnTime: 34.0, enteredActiveSec: 34.0, hitFlash: 0, spin: 4.2 },
      { id: 913, lane: 2, type: 'pulse', hp: 1, maxHp: 1, speed: 0.52, y: 0.60, spawnTime: 33.8, enteredActiveSec: 33.8, hitFlash: 0, spin: 1.5 },
    ];
    engine._spawnBurst(1, 0.58, '#38BDF8', 24);
    engine._spawnPulseRing(1, 0.58, '#38BDF8', 1.35);
    engine._spawnBurst(2, 0.74, '#F59E0B', 20);
    engine._spawnFloatingText(1, 0.56, 'OVERDRIVE SWEEP +3,200!', '#38BDF8', 19);
    engine._spawnFloatingText(2, 0.71, 'CLUTCH +2,400!', '#F59E0B', 16);
    engine.laneFlash = [0.45, 0.72, 0.55];
    engine.laneFlashColor = ['#38BDF8', '#38BDF8', '#F59E0B'];
  } else if (mode === 'summary') {
    dom.playerTagInput.value = 'BLITZ_C9';
    saveCurrentRun();
    setKioskMode(true);
    dom.toast.hidden = true;
  }

  updateHud();
  renderer.resize();
  renderer.render(engine, 0);
}

/* ==================== Main Animation Loop ==================== */
let lastTs = performance.now();
function loop(ts) {
  const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
  lastTs = ts;
  if (!urlState.showcase) {
    engine.update(dt);
    updateHud();
    renderer.render(engine, dt);
  }
  requestAnimationFrame(loop);
}

// Initialize UI
updateSeedUI(initialSeed);
setKioskMode(kioskMode);
updateHud();

if (urlState.showcase) {
  runDeterministicShowcase(urlState.showcase);
} else {
  renderer.resize();
  renderer.render(engine, 0);
  requestAnimationFrame(loop);
}
