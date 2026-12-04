/**
 * Skyline Blitz — Core 45-Second Reflex Arena Engine.
 * Pure deterministic ES module decoupled from DOM/Canvas so all game transitions,
 * scoring, Overdrive mechanics, telemetry (APM, Avg/p95 RT), and rank tiers are
 * unit-tested directly in Node.js and driven identically at 60 FPS in the browser.
 */

import {
  MATCH_DURATION_SEC,
  TARGET_ARCHETYPES,
  generateWaveSchedule,
  getArenaPhase,
  normalizeBoothSeed,
} from './waves.js';

export const OVERDRIVE_DURATION_SEC = 4.0;
export const OVERDRIVE_SLOW_SCALE = 0.55;
export const OVERDRIVE_SCORE_MULTIPLIER = 2;
export const ACTIVE_MIN_Y = 0.05;
export const CORE_BREACH_Y = 1.0;

export const RANK_TIERS = Object.freeze([
  { id: 'SKYLINE_PRO', label: 'SKYLINE PRO', short: 'PRO', minScore: 46000, color: '#38BDF8' },
  { id: 'MASTER', label: 'MASTER', short: 'MAS', minScore: 36000, color: '#A855F7' },
  { id: 'DIAMOND', label: 'DIAMOND', short: 'DIA', minScore: 27000, color: '#00AEEF' },
  { id: 'PLATINUM', label: 'PLATINUM', short: 'PLT', minScore: 19500, color: '#2DD4BF' },
  { id: 'GOLD', label: 'GOLD', short: 'GLD', minScore: 13000, color: '#F59E0B' },
  { id: 'SILVER', label: 'SILVER', short: 'SLV', minScore: 7500, color: '#CBD5E1' },
  { id: 'BRONZE', label: 'BRONZE', short: 'BRZ', minScore: 3500, color: '#D97706' },
  { id: 'IRON', label: 'IRON', short: 'IRN', minScore: 0, color: '#64748B' },
]);

export const DEFAULT_PUBLIC_BASE_URL = 'https://joyy28879-netizen.github.io/skyline-draft-c9/';

/**
 * Evaluates Rank Tier from final score & accuracy.
 * @param {number} score
 * @returns {{ id: string, label: string, short: string, minScore: number, color: string }}
 */
export function evaluateRankTier(score) {
  const safeScore = Math.max(0, Math.round(score || 0));
  for (const tier of RANK_TIERS) {
    if (safeScore >= tier.minScore) return tier;
  }
  return RANK_TIERS[RANK_TIERS.length - 1];
}

/**
 * Computes arithmetic mean and nearest-rank 95th percentile from reaction times (ms).
 * @param {number[]} samples
 * @returns {{ avgMs: number, p95Ms: number, fastestMs: number, count: number }}
 */
export function computeReactionStats(samples) {
  if (!Array.isArray(samples) || samples.length === 0) {
    return { avgMs: 0, p95Ms: 0, fastestMs: 0, count: 0 };
  }
  const clean = samples
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  if (clean.length === 0) {
    return { avgMs: 0, p95Ms: 0, fastestMs: 0, count: 0 };
  }
  const sum = clean.reduce((acc, v) => acc + v, 0);
  const p95Idx = Math.min(clean.length - 1, Math.max(0, Math.ceil(clean.length * 0.95) - 1));
  return {
    avgMs: Math.round(sum / clean.length),
    p95Ms: Math.round(clean[p95Idx]),
    fastestMs: Math.round(clean[0]),
    count: clean.length,
  };
}

/**
 * Computes combo multiplier (1.0x up to 4.0x in 0.5x increments every 5 streak).
 * @param {number} combo
 * @returns {number}
 */
export function getComboMultiplier(combo) {
  return 1 + Math.min(3.0, Math.floor(Math.max(0, combo) / 5) * 0.5);
}

/**
 * Sanitizes player callsign tag for booth leaderboard & QR URLs.
 * @param {string | null | undefined} raw
 * @returns {string}
 */
export function sanitizeCallsign(raw) {
  if (typeof raw !== 'string') return 'C9_FAN';
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 12);
  return cleaned.length >= 2 ? cleaned : 'C9_FAN';
}

/**
 * Parses URL query parameters for deterministic Booth Seed & Rival Challenge mode.
 * Example: ?seed=C9-BOOTH-20261204&rival=BLITZ&target=34200
 * @param {string} searchStr
 * @returns {{
 *   seed: string | null,
 *   rival: { tag: string, targetScore: number } | null,
 *   kiosk: boolean,
 *   showcase: string | null
 * }}
 */
export function parseChallengeParams(searchStr) {
  const query = typeof searchStr === 'string' ? searchStr : '';
  const params = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query);
  const rawSeed = params.get('seed');
  const rawRival = params.get('rival');
  const rawTarget = params.get('target');
  const rawKiosk = params.get('kiosk');
  const rawShowcase = params.get('showcase');

  const seed = rawSeed ? normalizeBoothSeed(rawSeed) : null;
  let rival = null;
  if (rawRival || rawTarget) {
    const parsedTarget = Number.parseInt(rawTarget || '0', 10);
    const targetScore = Number.isFinite(parsedTarget) && parsedTarget > 0 ? parsedTarget : 0;
    rival = {
      tag: sanitizeCallsign(rawRival || 'BOOTH_PRO'),
      targetScore,
    };
  }
  const kiosk = rawKiosk === '1' || rawKiosk === 'true';
  const showcase = rawShowcase && ['arena', 'overdrive', 'summary'].includes(rawShowcase)
    ? rawShowcase
    : null;

  return { seed, rival, kiosk, showcase };
}

/**
 * Builds a compact, QR-friendly Booth Rival Challenge URL targeting GitHub Pages.
 * @param {{ seed: string, rivalTag?: string, targetScore?: number, baseUrl?: string }} opts
 * @returns {string}
 */
export function buildChallengeUrl({
  seed,
  rivalTag,
  targetScore,
  baseUrl = DEFAULT_PUBLIC_BASE_URL,
}) {
  const cleanBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const params = new URLSearchParams();
  params.set('seed', normalizeBoothSeed(seed));
  if (rivalTag) {
    params.set('rival', sanitizeCallsign(rivalTag));
  }
  if (typeof targetScore === 'number' && Number.isFinite(targetScore) && targetScore > 0) {
    params.set('target', String(Math.round(targetScore)));
  }
  return `${cleanBase}?${params.toString()}`;
}

export class SkylineEngine {
  /**
   * @param {{ seed?: string, durationSec?: number, onEvent?: (evt: any) => void }} [options]
   */
  constructor(options = {}) {
    this.durationSec = options.durationSec ?? MATCH_DURATION_SEC;
    this.onEvent = typeof options.onEvent === 'function' ? options.onEvent : () => {};
    this.reset(options.seed);
  }

  /**
   * Resets match state for a new deterministic Booth Seed run.
   * @param {string} [seed]
   */
  reset(seed) {
    this.seed = normalizeBoothSeed(seed ?? this.seed);
    this.schedule = generateWaveSchedule(this.seed, this.durationSec);
    this.scheduleCursor = 0;

    this.status = 'ready'; // 'ready' | 'running' | 'finished'
    this.elapsedSec = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;

    this.overdriveCharge = 0; // 0..100
    this.overdriveRemaining = 0; // seconds remaining
    this.overdriveActivations = 0;
    this.shockwaveProgress = -1; // 0..1 animated lane sweep

    this.totalInputs = 0;
    this.validHits = 0;
    this.emptyMisses = 0;
    this.decoyHits = 0;
    this.decoysEvaded = 0;
    this.coreBreaches = 0;
    this.targetsCleared = 0;
    this.shieldsShattered = 0;
    this.clutchHits = 0;
    this.reactionSamplesMs = [];

    this.flashPenaltyRemaining = 0;
    this.screenShake = 0;
    this.laneFlash = [0, 0, 0];
    this.laneFlashColor = ['#00AEEF', '#00AEEF', '#00AEEF'];

    this.activeTargets = [];
    this.particles = [];
    this.floatingTexts = [];
    this.pulseRings = [];
  }

  start() {
    this.reset(this.seed);
    this.status = 'running';
    this.onEvent({ type: 'match_start', seed: this.seed });
  }

  get timeRemainingSec() {
    return Math.max(0, this.durationSec - this.elapsedSec);
  }

  get isOverdriveActive() {
    return this.overdriveRemaining > 0;
  }

  get isOverdriveReady() {
    return this.overdriveCharge >= 100 && !this.isOverdriveActive;
  }

  get currentPhase() {
    return getArenaPhase(this.elapsedSec);
  }

  get activeMultiplier() {
    const comboMult = getComboMultiplier(this.combo);
    return this.isOverdriveActive ? comboMult * OVERDRIVE_SCORE_MULTIPLIER : comboMult;
  }

  /**
   * Computes current live pro-esports telemetry snapshot.
   */
  getTelemetry() {
    const rt = computeReactionStats(this.reactionSamplesMs);
    const activeSec = Math.max(1, this.elapsedSec);
    const apm = Math.round((this.totalInputs / activeSec) * 60);
    const accuracyPct = this.totalInputs === 0
      ? 100
      : Math.round((this.validHits / this.totalInputs) * 100);
    const rank = evaluateRankTier(this.score);

    return {
      seed: this.seed,
      status: this.status,
      elapsedSec: Number(this.elapsedSec.toFixed(2)),
      timeRemainingSec: Number(this.timeRemainingSec.toFixed(2)),
      score: Math.round(this.score),
      combo: this.combo,
      maxCombo: this.maxCombo,
      multiplier: this.activeMultiplier,
      overdriveCharge: Math.round(this.overdriveCharge),
      overdriveRemaining: Number(this.overdriveRemaining.toFixed(2)),
      overdriveReady: this.isOverdriveReady,
      overdriveActive: this.isOverdriveActive,
      overdriveActivations: this.overdriveActivations,
      avgReactionMs: rt.avgMs,
      p95ReactionMs: rt.p95Ms,
      fastestReactionMs: rt.fastestMs,
      apm,
      accuracyPct,
      totalInputs: this.totalInputs,
      validHits: this.validHits,
      emptyMisses: this.emptyMisses,
      decoyHits: this.decoyHits,
      decoysEvaded: this.decoysEvaded,
      coreBreaches: this.coreBreaches,
      targetsCleared: this.targetsCleared,
      shieldsShattered: this.shieldsShattered,
      clutchHits: this.clutchHits,
      rank,
      phase: this.currentPhase,
    };
  }

  /**
   * Advances simulation by dt seconds (clamped to avoid spiral of death on tab switch).
   * @param {number} dtSec
   */
  update(dtSec) {
    const dt = Math.min(0.1, Math.max(0, dtSec));
    if (this.status !== 'running') {
      this._updateEffects(dt);
      return;
    }

    this.elapsedSec += dt;

    // Update Overdrive countdown & sweep shockwave
    if (this.overdriveRemaining > 0) {
      this.overdriveRemaining = Math.max(0, this.overdriveRemaining - dt);
    }
    if (this.shockwaveProgress >= 0) {
      this.shockwaveProgress += dt * 2.4;
      if (this.shockwaveProgress >= 1.15) {
        this.shockwaveProgress = -1;
      }
    }

    // Spawn scheduled targets whose spawnTime <= elapsedSec
    while (
      this.scheduleCursor < this.schedule.length &&
      this.schedule[this.scheduleCursor].spawnTime <= this.elapsedSec
    ) {
      const evt = this.schedule[this.scheduleCursor++];
      this.activeTargets.push({
        id: evt.id,
        lane: evt.lane,
        type: evt.type,
        hp: evt.hp,
        maxHp: evt.maxHp,
        speed: evt.speed,
        y: 0.0,
        spawnTime: evt.spawnTime,
        enteredActiveSec: evt.spawnTime,
        hitFlash: 0,
        spin: evt.id * 0.7,
      });
    }

    // Move active targets downward toward Cloud9 Core
    const speedScale = this.isOverdriveActive ? OVERDRIVE_SLOW_SCALE : 1.0;
    const surviving = [];

    for (const target of this.activeTargets) {
      target.y += target.speed * speedScale * dt;
      target.spin += dt * 2.8;
      if (target.hitFlash > 0) {
        target.hitFlash = Math.max(0, target.hitFlash - dt * 5);
      }

      if (target.y >= CORE_BREACH_Y) {
        if (target.type === 'decoy') {
          this.decoysEvaded += 1;
          this.score += 25;
          this._spawnFloatingText(target.lane, 0.88, 'DISCIPLINE +25', '#10B981', 12);
          this.onEvent({ type: 'decoy_evaded', lane: target.lane });
        } else {
          this.coreBreaches += 1;
          this.combo = 0;
          this.screenShake = Math.max(this.screenShake, 0.25);
          this.laneFlash[target.lane] = 0.55;
          this.laneFlashColor[target.lane] = '#F43F5E';
          this._spawnFloatingText(target.lane, 0.9, 'CORE BREACH', '#F43F5E', 13);
          this.onEvent({ type: 'core_breach', lane: target.lane, targetType: target.type });
        }
        continue;
      }
      surviving.push(target);
    }

    this.activeTargets = surviving;
    this._updateEffects(dt);

    if (this.elapsedSec >= this.durationSec) {
      this.elapsedSec = this.durationSec;
      this.status = 'finished';
      this.overdriveRemaining = 0;
      this.shockwaveProgress = -1;
      this.activeTargets = [];
      this.onEvent({ type: 'match_end', telemetry: this.getTelemetry() });
    }
  }

  /**
   * Handles a player intercept action on a lane (keyboard A/S/D, 1/2/3, or pointer tap).
   * If pointerY is passed (normalized 0..1), prioritizes a target directly under the tap.
   *
   * @param {number} lane  0 | 1 | 2
   * @param {number | null} [pointerY]
   * @returns {{ outcome: string, pointsDelta: number, targetType?: string, reactionMs?: number }}
   */
  triggerLane(lane, pointerY = null) {
    if (this.status !== 'running' || lane < 0 || lane > 2) {
      return { outcome: 'ignored', pointsDelta: 0 };
    }

    this.totalInputs += 1;
    this.laneFlash[lane] = 0.45;
    this.laneFlashColor[lane] = '#00AEEF';

    const laneTargets = this.activeTargets
      .filter((t) => t.lane === lane && t.y >= ACTIVE_MIN_Y)
      .sort((a, b) => b.y - a.y); // closest to Cloud9 Core first

    if (laneTargets.length === 0) {
      this.emptyMisses += 1;
      this.combo = 0;
      this.laneFlashColor[lane] = '#64748B';
      this._spawnFloatingText(lane, 0.78, 'WHIFF', '#94A3B8', 12);
      this.onEvent({ type: 'miss', lane });
      return { outcome: 'miss', pointsDelta: 0 };
    }

    let chosen = laneTargets[0];
    if (typeof pointerY === 'number' && Number.isFinite(pointerY)) {
      let bestDist = Infinity;
      for (const candidate of laneTargets) {
        const d = Math.abs(candidate.y - pointerY);
        if (d < 0.14 && d < bestDist) {
          bestDist = d;
          chosen = candidate;
        }
      }
    }

    const spec = TARGET_ARCHETYPES[chosen.type.toUpperCase()];

    // Case 1: Decoy Flashbang (DO NOT HIT!)
    if (spec.isDecoy) {
      this.decoyHits += 1;
      this.combo = 0;
      const penalty = spec.basePoints; // -150
      this.score = Math.max(0, this.score + penalty);
      this.flashPenaltyRemaining = 0.48;
      this.screenShake = 0.6;
      this.laneFlash[lane] = 0.9;
      this.laneFlashColor[lane] = '#F43F5E';

      this._removeTarget(chosen.id);
      this._spawnBurst(lane, chosen.y, '#F43F5E', 18);
      this._spawnPulseRing(lane, chosen.y, '#F43F5E', 1.2);
      this._spawnFloatingText(lane, chosen.y, 'DECOY FLASH! -150', '#F43F5E', 16);
      this.onEvent({ type: 'decoy_hit', lane, pointsDelta: penalty });
      return { outcome: 'decoy', pointsDelta: penalty, targetType: 'decoy' };
    }

    // Valid target intercept
    this.validHits += 1;
    const rawElapsedMs = Math.round((this.elapsedSec - chosen.enteredActiveSec) * 1000);
    const reactionMs = Math.max(85, Math.min(2400, rawElapsedMs));
    this.reactionSamplesMs.push(reactionMs);

    // Reflex speed bonus (fast snap reactions under 480ms earn extra points)
    const speedBonus = reactionMs <= 260
      ? 150
      : reactionMs <= 420
        ? 90
        : reactionMs <= 620
          ? 40
          : 0;

    // Case 2: Aegis Shield Core first hit (armor crack)
    if (chosen.hp > 1) {
      chosen.hp -= 1;
      chosen.hitFlash = 1.0;
      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      const pts = Math.round((spec.crackPoints + Math.round(speedBonus * 0.4)) * this.activeMultiplier);
      this.score += pts;
      this._addOverdrive(spec.crackOverdriveGain);
      this.laneFlashColor[lane] = '#38BDF8';
      this._spawnBurst(lane, chosen.y, '#BAE6FD', 12);
      this._spawnPulseRing(lane, chosen.y, '#38BDF8', 0.85);
      this._spawnFloatingText(lane, chosen.y - 0.04, `SHIELD CRACK +${pts}`, '#38BDF8', 14);
      this.onEvent({
        type: 'shield_crack',
        lane,
        combo: this.combo,
        pointsDelta: pts,
        reactionMs,
      });
      return { outcome: 'crack', pointsDelta: pts, targetType: chosen.type, reactionMs };
    }

    // Case 3: Target Destroyed (Pulse Drone, Aegis Shatter, or Clutch Gold Orb)
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.targetsCleared += 1;
    if (chosen.type === 'aegis') this.shieldsShattered += 1;
    if (chosen.type === 'clutch') this.clutchHits += 1;

    const totalPts = Math.round((spec.basePoints + speedBonus) * this.activeMultiplier);
    this.score += totalPts;
    this._addOverdrive(spec.overdriveGain);

    this.laneFlashColor[lane] = spec.color;
    this._removeTarget(chosen.id);
    this._spawnBurst(lane, chosen.y, spec.color, chosen.type === 'clutch' ? 24 : 16);
    this._spawnPulseRing(lane, chosen.y, spec.color, chosen.type === 'clutch' ? 1.35 : 1.0);

    const tag = chosen.type === 'clutch'
      ? `CLUTCH +${totalPts}!`
      : chosen.type === 'aegis'
        ? `SHATTER +${totalPts}`
        : speedBonus >= 90
          ? `SNAP +${totalPts}`
          : `+${totalPts}`;
    this._spawnFloatingText(lane, chosen.y, tag, spec.color, chosen.type === 'clutch' ? 17 : 14);

    this.onEvent({
      type: 'hit',
      lane,
      targetType: chosen.type,
      combo: this.combo,
      pointsDelta: totalPts,
      reactionMs,
      overdriveReady: this.isOverdriveReady,
    });
    return { outcome: 'hit', pointsDelta: totalPts, targetType: chosen.type, reactionMs };
  }

  /**
   * Activates CLOUD9 OVERDRIVE when meter reaches 100%.
   * Triggers 4s bullet-time + 2x score multiplier + instant lane-wide shockwave sweep.
   * @returns {{ activated: boolean, sweptCount: number, pointsDelta: number }}
   */
  activateOverdrive() {
    if (this.status !== 'running' || !this.isOverdriveReady) {
      return { activated: false, sweptCount: 0, pointsDelta: 0 };
    }

    this.totalInputs += 1;
    this.validHits += 1;
    this.overdriveCharge = 0;
    this.overdriveRemaining = OVERDRIVE_DURATION_SEC;
    this.overdriveActivations += 1;
    this.shockwaveProgress = 0.0;
    this.screenShake = 0.45;

    let sweptCount = 0;
    let totalBonus = 0;
    const toSweep = [...this.activeTargets];
    this.activeTargets = [];

    for (const target of toSweep) {
      const spec = TARGET_ARCHETYPES[target.type.toUpperCase()];
      if (spec.isDecoy) {
        // Shockwave vaporizes decoys safely without penalty!
        this.decoysEvaded += 1;
        this._spawnBurst(target.lane, target.y, '#94A3B8', 10);
        this._spawnFloatingText(target.lane, target.y, 'PURGED', '#38BDF8', 12);
        continue;
      }
      sweptCount += 1;
      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.targetsCleared += 1;
      if (target.type === 'aegis') this.shieldsShattered += 1;
      if (target.type === 'clutch') this.clutchHits += 1;
      const pts = Math.round(spec.basePoints * this.activeMultiplier);
      totalBonus += pts;
      this.score += pts;
      this._spawnBurst(target.lane, target.y, '#38BDF8', 16);
      this._spawnPulseRing(target.lane, target.y, '#38BDF8', 1.15);
    }

    for (let l = 0; l < 3; l += 1) {
      this.laneFlash[l] = 0.85;
      this.laneFlashColor[l] = '#38BDF8';
    }

    this._spawnFloatingText(
      1,
      0.46,
      sweptCount > 0 ? `OVERDRIVE SWEEP +${totalBonus}!` : 'CLOUD9 OVERDRIVE 2×!',
      '#38BDF8',
      19
    );

    this.onEvent({
      type: 'overdrive',
      sweptCount,
      pointsDelta: totalBonus,
      combo: this.combo,
    });

    return { activated: true, sweptCount, pointsDelta: totalBonus };
  }

  _addOverdrive(amount) {
    if (this.isOverdriveActive) return;
    this.overdriveCharge = Math.min(100, this.overdriveCharge + amount);
  }

  _removeTarget(id) {
    this.activeTargets = this.activeTargets.filter((t) => t.id !== id);
  }

  _spawnBurst(lane, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (i % 3) * 0.21;
      const speed = 0.22 + ((i * 37) % 100) / 170;
      this.particles.push({
        lane,
        xOffset: 0,
        y,
        vx: Math.cos(angle) * speed * 0.45,
        vy: Math.sin(angle) * speed * 0.52,
        size: 2.5 + (i % 4),
        color,
        life: 0.42 + (i % 5) * 0.06,
        maxLife: 0.65,
      });
    }
  }

  _spawnPulseRing(lane, y, color, scale = 1.0) {
    this.pulseRings.push({
      lane,
      y,
      color,
      scale,
      progress: 0,
    });
  }

  _spawnFloatingText(lane, y, text, color, size = 14) {
    this.floatingTexts.push({
      lane,
      y,
      text,
      color,
      size,
      life: 0.85,
      maxLife: 0.85,
    });
  }

  _updateEffects(dt) {
    if (this.flashPenaltyRemaining > 0) {
      this.flashPenaltyRemaining = Math.max(0, this.flashPenaltyRemaining - dt);
    }
    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - dt * 2.4);
    }
    for (let i = 0; i < 3; i += 1) {
      if (this.laneFlash[i] > 0) {
        this.laneFlash[i] = Math.max(0, this.laneFlash[i] - dt * 2.8);
      }
    }

    this.particles = this.particles.filter((p) => {
      p.xOffset += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      return p.life > 0;
    });

    this.pulseRings = this.pulseRings.filter((r) => {
      r.progress += dt * 2.8;
      return r.progress < 1;
    });

    this.floatingTexts = this.floatingTexts.filter((ft) => {
      ft.y -= dt * 0.14;
      ft.life -= dt;
      return ft.life > 0;
    });
  }
}
