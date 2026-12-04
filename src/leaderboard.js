/**
 * Persistent Local Booth Leaderboard for Skyline Blitz.
 * Pre-seeded with clearly labeled `BOOTH BENCHMARK` exhibition runs so first-time
 * event booth visitors immediately see target pace, reaction benchmarks, and rank tiers.
 */

import { evaluateRankTier, sanitizeCallsign } from './engine.js';
import { getDailyBoothSeed, normalizeBoothSeed } from './waves.js';

export const LEADERBOARD_STORAGE_KEY = 'skyline_blitz_c9_leaderboard_v1';
export const MAX_LEADERBOARD_ENTRIES = 25;

/**
 * Generates realistic Cloud9 event booth benchmark scores clearly marked `BOOTH BENCHMARK`.
 * @param {string} [defaultSeed]
 */
export function createBoothBenchmarks(defaultSeed = getDailyBoothSeed()) {
  const seed = normalizeBoothSeed(defaultSeed);
  return [
    {
      id: 'bench-1',
      tag: 'C9_SKYLINE',
      score: 48650,
      avgReactionMs: 194,
      p95ReactionMs: 262,
      apm: 162,
      accuracyPct: 97,
      maxCombo: 29,
      seed,
      source: 'BOOTH BENCHMARK',
      rank: evaluateRankTier(48650),
      recordedAt: '2026-12-04T09:00:00Z',
    },
    {
      id: 'bench-2',
      tag: 'STRATOS_9',
      score: 39420,
      avgReactionMs: 218,
      p95ReactionMs: 295,
      apm: 149,
      accuracyPct: 95,
      maxCombo: 24,
      seed,
      source: 'BOOTH BENCHMARK',
      rank: evaluateRankTier(39420),
      recordedAt: '2026-12-04T09:15:00Z',
    },
    {
      id: 'bench-3',
      tag: 'AEGIS_CTRL',
      score: 31280,
      avgReactionMs: 246,
      p95ReactionMs: 328,
      apm: 138,
      accuracyPct: 92,
      maxCombo: 19,
      seed,
      source: 'BOOTH BENCHMARK',
      rank: evaluateRankTier(31280),
      recordedAt: '2026-12-04T09:30:00Z',
    },
    {
      id: 'bench-4',
      tag: 'CLUTCH_FAN',
      score: 23140,
      avgReactionMs: 274,
      p95ReactionMs: 360,
      apm: 124,
      accuracyPct: 89,
      maxCombo: 15,
      seed,
      source: 'BOOTH BENCHMARK',
      rank: evaluateRankTier(23140),
      recordedAt: '2026-12-04T09:45:00Z',
    },
    {
      id: 'bench-5',
      tag: 'BOOTH_MVP',
      score: 16400,
      avgReactionMs: 312,
      p95ReactionMs: 410,
      apm: 112,
      accuracyPct: 86,
      maxCombo: 11,
      seed,
      source: 'BOOTH BENCHMARK',
      rank: evaluateRankTier(16400),
      recordedAt: '2026-12-04T10:00:00Z',
    },
  ];
}

/**
 * Sorts leaderboard entries descending by score, then lower avgReactionMs, then higher accuracyPct.
 * @param {Array<any>} entries
 */
export function sortLeaderboard(entries) {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const rtA = a.avgReactionMs || 9999;
    const rtB = b.avgReactionMs || 9999;
    if (rtA !== rtB) return rtA - rtB;
    return (b.accuracyPct || 0) - (a.accuracyPct || 0);
  });
}

export class BoothLeaderboard {
  /**
   * @param {{ storage?: Storage | null, defaultSeed?: string }} [options]
   */
  constructor(options = {}) {
    this.storage = options.storage !== undefined
      ? options.storage
      : (typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null);
    this.defaultSeed = normalizeBoothSeed(options.defaultSeed ?? getDailyBoothSeed());
    this.entries = this._load();
  }

  _load() {
    if (this.storage) {
      try {
        const raw = this.storage.getItem(LEADERBOARD_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return sortLeaderboard(parsed.map((item) => ({
              ...item,
              rank: evaluateRankTier(item.score),
            })));
          }
        }
      } catch {
        // Fallback to clean benchmark seed on corrupt storage
      }
    }
    const seeded = sortLeaderboard(createBoothBenchmarks(this.defaultSeed));
    this._save(seeded);
    return seeded;
  }

  _save(entries) {
    if (!this.storage) return;
    try {
      this.storage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // Ignore quota errors in restricted kiosk sandboxes
    }
  }

  /**
   * Records a completed player run and returns its 1-based standing on the leaderboard.
   * @param {{
   *   tag: string,
   *   score: number,
   *   avgReactionMs: number,
   *   p95ReactionMs: number,
   *   apm: number,
   *   accuracyPct: number,
   *   maxCombo: number,
   *   seed: string
   * }} run
   * @returns {{ entry: any, placement: number }}
   */
  recordRun(run) {
    const score = Math.max(0, Math.round(run.score || 0));
    const entry = {
      id: `run-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      tag: sanitizeCallsign(run.tag),
      score,
      avgReactionMs: Math.round(run.avgReactionMs || 0),
      p95ReactionMs: Math.round(run.p95ReactionMs || 0),
      apm: Math.round(run.apm || 0),
      accuracyPct: Math.round(run.accuracyPct || 0),
      maxCombo: Math.round(run.maxCombo || 0),
      seed: normalizeBoothSeed(run.seed),
      source: 'PLAYER',
      rank: evaluateRankTier(score),
      recordedAt: new Date().toISOString(),
    };

    this.entries = sortLeaderboard([...this.entries, entry]).slice(0, MAX_LEADERBOARD_ENTRIES);
    this._save(this.entries);

    const placement = this.entries.findIndex((e) => e.id === entry.id) + 1;
    return { entry, placement };
  }

  /**
   * Returns top N entries, optionally filtered to a specific Booth Seed.
   * @param {{ limit?: number, seed?: string | null }} [opts]
   */
  getTop({ limit = 7, seed = null } = {}) {
    const list = seed
      ? this.entries.filter((e) => normalizeBoothSeed(e.seed) === normalizeBoothSeed(seed))
      : this.entries;
    return list.slice(0, limit);
  }

  /**
   * Counts total live player runs recorded at this booth station (excluding pre-seeded benchmarks).
   */
  getPlayerRunCount() {
    return this.entries.filter((e) => e.source === 'PLAYER').length;
  }

  /**
   * Resets leaderboard back to clean booth benchmarks.
   * @param {string} [seed]
   */
  resetToBenchmarks(seed = this.defaultSeed) {
    this.entries = sortLeaderboard(createBoothBenchmarks(seed));
    this._save(this.entries);
    return this.entries;
  }
}
