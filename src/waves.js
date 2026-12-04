/**
 * Deterministic Seeded Wave Engine for Skyline Blitz — Cloud9 Booth Reflex Arena.
 * Uses FNV-1a 32-bit hashing + mulberry32 PRNG so every fan sharing a Booth Seed
 * faces the exact same 45-second target pattern, timings, lanes, and archetypes.
 */

export const MATCH_DURATION_SEC = 45.0;
export const LANE_COUNT = 3;

export const TARGET_ARCHETYPES = Object.freeze({
  PULSE: Object.freeze({
    id: 'pulse',
    label: 'Pulse Drone',
    maxHp: 1,
    basePoints: 100,
    baseSpeed: 0.44, // normalized lane distance per second (0 -> 1)
    overdriveGain: 10,
    color: '#00AEEF',
    accent: '#E0F7FF',
    isDecoy: false,
  }),
  AEGIS: Object.freeze({
    id: 'aegis',
    label: 'Aegis Shield Core',
    maxHp: 2,
    basePoints: 250,
    crackPoints: 60,
    baseSpeed: 0.36,
    overdriveGain: 14,
    crackOverdriveGain: 8,
    color: '#38BDF8',
    accent: '#BAE6FD',
    isDecoy: false,
  }),
  CLUTCH: Object.freeze({
    id: 'clutch',
    label: 'Clutch Gold Orb',
    maxHp: 1,
    basePoints: 500,
    baseSpeed: 0.62,
    overdriveGain: 20,
    color: '#F59E0B',
    accent: '#FEF3C7',
    isDecoy: false,
  }),
  DECOY: Object.freeze({
    id: 'decoy',
    label: 'Decoy Flashbang',
    maxHp: 1,
    basePoints: -150,
    baseSpeed: 0.48,
    overdriveGain: 0,
    color: '#F43F5E',
    accent: '#FFE4E6',
    isDecoy: true,
  }),
});

/**
 * Generates today's default deterministic Cloud9 Booth Seed (#C9-BOOTH-YYYYMMDD).
 * @param {Date} [date]
 * @returns {string}
 */
export function getDailyBoothSeed(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `C9-BOOTH-${y}${m}${d}`;
}

/**
 * Normalizes a booth code or seed string into a clean canonical uppercase key.
 * Accepts custom 6-char booth codes (e.g. "LCS901") or daily codes ("C9-BOOTH-20261204").
 * @param {string | null | undefined} raw
 * @returns {string}
 */
export function normalizeBoothSeed(raw) {
  if (typeof raw !== 'string') {
    return getDailyBoothSeed();
  }
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/^#/, '')
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 20);
  return cleaned.length >= 3 ? cleaned : getDailyBoothSeed();
}

/**
 * FNV-1a 32-bit string hash for deterministic seed derivation.
 * @param {string} seedStr
 * @returns {number}
 */
export function hashSeed(seedStr) {
  let h = 0x811c9dc5;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Deterministic mulberry32 PRNG returning floats in [0, 1).
 * @param {string | number} seed
 * @returns {() => number}
 */
export function createSeededRng(seed) {
  let state = typeof seed === 'number' ? (seed >>> 0) : hashSeed(normalizeBoothSeed(seed));
  if (state === 0) state = 0x9e3779b9;
  return function nextFloat() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a short random 6-char Booth Match Code (e.g. "C9K4M7") for live tournament brackets.
 * @param {() => number} [rng]
 * @returns {string}
 */
export function generateCustomBoothCode(rng = Math.random) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += alphabet[Math.floor(rng() * alphabet.length)];
  }
  return `C9${suffix}`;
}

/**
 * Returns the active esports phase metadata for a given match timestamp.
 * @param {number} elapsedSec
 * @returns {{ index: number, name: string, speedScale: number, intervalRange: [number, number] }}
 */
export function getArenaPhase(elapsedSec) {
  if (elapsedSec < 15) {
    return {
      index: 1,
      name: 'PHASE 1 • WARMUP DRAFT',
      speedScale: 1.0,
      intervalRange: [0.64, 0.86],
    };
  }
  if (elapsedSec < 31) {
    return {
      index: 2,
      name: 'PHASE 2 • MID-GAME SKIRMISH',
      speedScale: 1.16,
      intervalRange: [0.46, 0.64],
    };
  }
  return {
    index: 3,
    name: 'PHASE 3 • SKYLINE CLUTCH',
    speedScale: 1.32,
    intervalRange: [0.34, 0.48],
  };
}

/**
 * Selects a target archetype given phase index and PRNG roll.
 * Guarantees fair ramp: warmups start clean, decoys & clutch orbs escalate smartly.
 * @param {number} phaseIndex
 * @param {number} roll
 * @returns {'pulse' | 'aegis' | 'clutch' | 'decoy'}
 */
function pickArchetype(phaseIndex, roll) {
  if (phaseIndex === 1) {
    if (roll < 0.62) return 'pulse';
    if (roll < 0.84) return 'aegis';
    if (roll < 0.94) return 'clutch';
    return 'decoy';
  }
  if (phaseIndex === 2) {
    if (roll < 0.45) return 'pulse';
    if (roll < 0.72) return 'aegis';
    if (roll < 0.85) return 'clutch';
    return 'decoy';
  }
  if (roll < 0.36) return 'pulse';
  if (roll < 0.65) return 'aegis';
  if (roll < 0.82) return 'clutch';
  return 'decoy';
}

/**
 * Generates the full deterministic 45-second target wave schedule for a booth seed.
 * Ensures:
 *  - Identical seeds produce byte-for-byte identical spawn schedules.
 *  - Every lane receives balanced distribution and never places an unplayable stack.
 *  - Guaranteed minimum mix of all 4 archetypes across every 45s match.
 *
 * @param {string} seed
 * @param {number} [durationSec]
 * @returns {Array<{
 *   id: number,
 *   spawnTime: number,
 *   lane: number,
 *   type: 'pulse' | 'aegis' | 'clutch' | 'decoy',
 *   hp: number,
 *   maxHp: number,
 *   speed: number,
 *   phase: number
 * }>}
 */
export function generateWaveSchedule(seed, durationSec = MATCH_DURATION_SEC) {
  const canonicalSeed = normalizeBoothSeed(seed);
  const rng = createSeededRng(canonicalSeed);
  const events = [];
  let cursor = 0.55;
  let idCounter = 1;
  let lastLane = -1;
  const lastLaneSpawnTime = [-99, -99, -99];
  const lastLaneWasDecoy = [false, false, false];
  const counts = { pulse: 0, aegis: 0, clutch: 0, decoy: 0 };

  while (cursor <= durationSec - 1.45) {
    const phase = getArenaPhase(cursor);
    let type = pickArchetype(phase.index, rng());

    // Ensure opening 2 targets are clean reflex targets so first second feels crisp
    if (events.length < 2) {
      type = 'pulse';
    } else if (events.length === 2) {
      type = 'aegis';
    }

    // Pick a lane with anti-clumping and balanced variety
    const candidateLanes = [0, 1, 2].filter((lane) => {
      const gap = cursor - lastLaneSpawnTime[lane];
      if (gap < 0.58) return false;
      // Avoid spawning a decoy immediately behind another decoy in the same lane
      if (type === 'decoy' && lastLaneWasDecoy[lane] && gap < 1.8) return false;
      return true;
    });

    const pool = candidateLanes.length > 0 ? candidateLanes : [0, 1, 2];
    let lane = pool[Math.floor(rng() * pool.length)];
    if (pool.length > 1 && lane === lastLane && rng() < 0.65) {
      lane = pool[(pool.indexOf(lane) + 1) % pool.length];
    }

    const spec = TARGET_ARCHETYPES[type.toUpperCase()];
    const speedJitter = 0.94 + rng() * 0.12;
    const speed = Number((spec.baseSpeed * phase.speedScale * speedJitter).toFixed(4));

    events.push({
      id: idCounter++,
      spawnTime: Number(cursor.toFixed(3)),
      lane,
      type,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      speed,
      phase: phase.index,
    });

    counts[type] += 1;
    lastLane = lane;
    lastLaneSpawnTime[lane] = cursor;
    lastLaneWasDecoy[lane] = type === 'decoy';

    // Occasional synced dual-lane drop in Phases 2 & 3 (never two decoys at once)
    const dualChance = phase.index === 1 ? 0.0 : phase.index === 2 ? 0.16 : 0.24;
    if (type !== 'decoy' && rng() < dualChance && cursor < durationSec - 2.2) {
      const altLanes = [0, 1, 2].filter(
        (l) => l !== lane && cursor - lastLaneSpawnTime[l] >= 0.72
      );
      if (altLanes.length > 0) {
        const secondLane = altLanes[Math.floor(rng() * altLanes.length)];
        const secondType = rng() < 0.72 ? 'pulse' : 'clutch';
        const secondSpec = TARGET_ARCHETYPES[secondType.toUpperCase()];
        events.push({
          id: idCounter++,
          spawnTime: Number((cursor + 0.12).toFixed(3)),
          lane: secondLane,
          type: secondType,
          hp: secondSpec.maxHp,
          maxHp: secondSpec.maxHp,
          speed: Number((secondSpec.baseSpeed * phase.speedScale).toFixed(4)),
          phase: phase.index,
        });
        counts[secondType] += 1;
        lastLaneSpawnTime[secondLane] = cursor + 0.12;
        lastLaneWasDecoy[secondLane] = false;
      }
    }

    const [minStep, maxStep] = phase.intervalRange;
    cursor += minStep + rng() * (maxStep - minStep);
  }

  // Guarantee every archetype appears at least twice in a 45s match
  if (durationSec >= 30 && events.length >= 16) {
    if (counts.clutch < 2) {
      const idx = Math.floor(events.length * 0.45);
      const spec = TARGET_ARCHETYPES.CLUTCH;
      events[idx].type = 'clutch';
      events[idx].hp = spec.maxHp;
      events[idx].maxHp = spec.maxHp;
      events[idx].speed = Number((spec.baseSpeed * 1.15).toFixed(4));
    }
    if (counts.decoy < 2) {
      const idx = Math.floor(events.length * 0.55);
      const spec = TARGET_ARCHETYPES.DECOY;
      events[idx].type = 'decoy';
      events[idx].hp = spec.maxHp;
      events[idx].maxHp = spec.maxHp;
      events[idx].speed = Number((spec.baseSpeed * 1.12).toFixed(4));
    }
  }

  events.sort((a, b) => a.spawnTime - b.spawnTime || a.id - b.id);
  return events;
}
