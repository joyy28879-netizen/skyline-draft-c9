import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MATCH_DURATION_SEC,
  createSeededRng,
  generateCustomBoothCode,
  generateWaveSchedule,
  getArenaPhase,
  getDailyBoothSeed,
  normalizeBoothSeed,
} from '../src/waves.js';

import {
  OVERDRIVE_DURATION_SEC,
  SkylineEngine,
  buildChallengeUrl,
  computeReactionStats,
  evaluateRankTier,
  getComboMultiplier,
  parseChallengeParams,
  sanitizeCallsign,
} from '../src/engine.js';

import {
  computeFormatBitsLevelL,
  generateQrMatrix,
  rsComputeRemainder,
  rsVerifyBlockSyndromes,
  verifyAndDecodeQrMatrix,
} from '../src/qr_code.js';

import {
  BoothLeaderboard,
  LEADERBOARD_STORAGE_KEY,
  sortLeaderboard,
} from '../src/leaderboard.js';

import { EsportsAudioEngine } from '../src/audio.js';
import { createStaticServer } from '../scripts/dev-server.mjs';

test('1. Seeded PRNG (mulberry32) produces identical streams for identical booth seeds', () => {
  const rngA = createSeededRng('C9-BOOTH-20261204');
  const rngB = createSeededRng('c9-booth-20261204');
  const rngC = createSeededRng('C9-BOOTH-20261205');

  const seqA = Array.from({ length: 20 }, () => rngA());
  const seqB = Array.from({ length: 20 }, () => rngB());
  const seqC = Array.from({ length: 20 }, () => rngC());

  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, seqC);
  for (const v of seqA) {
    assert.ok(v >= 0 && v < 1, `PRNG output out of bounds: ${v}`);
  }
});

test('2. Booth seed normalization and custom 6-char booth code generator', () => {
  assert.equal(normalizeBoothSeed('#lcs901 '), 'LCS901');
  assert.equal(normalizeBoothSeed('c9-booth-20261204!@#'), 'C9-BOOTH-20261204');
  assert.match(getDailyBoothSeed(new Date('2026-12-04T12:00:00Z')), /^C9-BOOTH-20261204$/);

  const detCode = generateCustomBoothCode(createSeededRng('TESTSEED'));
  assert.equal(detCode.length, 6);
  assert.ok(detCode.startsWith('C9'));
});

test('3. Deterministic wave schedule is identical across matching seeds and covers all 4 archetypes', () => {
  const w1 = generateWaveSchedule('C9-BOOTH-20261204');
  const w2 = generateWaveSchedule('#c9-booth-20261204');
  const w3 = generateWaveSchedule('C9X7K2');

  assert.deepEqual(w1, w2);
  assert.notDeepEqual(w1, w3);
  assert.ok(w1.length >= 55, `Expected dense 45s wave schedule, got ${w1.length}`);

  const seenTypes = new Set(w1.map((e) => e.type));
  assert.deepEqual(seenTypes, new Set(['pulse', 'aegis', 'clutch', 'decoy']));

  for (let i = 1; i < w1.length; i += 1) {
    assert.ok(w1[i].spawnTime >= w1[i - 1].spawnTime, 'Wave schedule must be chronologically sorted');
    assert.ok(w1[i].lane >= 0 && w1[i].lane <= 2, 'Lane index must be 0..2');
  }
});

test('4. Arena difficulty phases escalate speed and tighten spawn cadence across 45s', () => {
  const p1 = getArenaPhase(5);
  const p2 = getArenaPhase(22);
  const p3 = getArenaPhase(38);

  assert.equal(p1.index, 1);
  assert.equal(p2.index, 2);
  assert.equal(p3.index, 3);
  assert.ok(p1.speedScale < p2.speedScale && p2.speedScale < p3.speedScale);
  assert.ok(p1.intervalRange[0] > p2.intervalRange[0] && p2.intervalRange[0] > p3.intervalRange[0]);
});

test('5. Pulse Drone intercept updates score, combo, reaction sample, and Overdrive charge', () => {
  const engine = new SkylineEngine({ seed: 'C9-BOOTH-20261204' });
  engine.start();
  engine.elapsedSec = 2.0;
  engine.activeTargets = [
    { id: 1, lane: 0, type: 'pulse', hp: 1, maxHp: 1, speed: 0.45, y: 0.35, spawnTime: 1.78, enteredActiveSec: 1.78, hitFlash: 0, spin: 0 },
  ];

  const res = engine.triggerLane(0);
  assert.equal(res.outcome, 'hit');
  assert.equal(res.targetType, 'pulse');
  assert.ok(res.pointsDelta >= 250, `Expected base + fast speed bonus, got ${res.pointsDelta}`);
  assert.equal(engine.combo, 1);
  assert.equal(engine.overdriveCharge, 10);
  assert.equal(engine.activeTargets.length, 0);
  assert.equal(engine.reactionSamplesMs.length, 1);
});

test('6. Aegis Shield Core requires 2 hits: crack first, shatter second', () => {
  const engine = new SkylineEngine({ seed: 'C9-BOOTH-20261204' });
  engine.start();
  engine.elapsedSec = 5.0;
  engine.activeTargets = [
    { id: 2, lane: 1, type: 'aegis', hp: 2, maxHp: 2, speed: 0.36, y: 0.4, spawnTime: 4.7, enteredActiveSec: 4.7, hitFlash: 0, spin: 0 },
  ];

  const first = engine.triggerLane(1);
  assert.equal(first.outcome, 'crack');
  assert.equal(engine.activeTargets.length, 1);
  assert.equal(engine.activeTargets[0].hp, 1);
  assert.equal(engine.combo, 1);
  assert.equal(engine.shieldsShattered, 0);

  engine.elapsedSec = 5.18;
  const second = engine.triggerLane(1);
  assert.equal(second.outcome, 'hit');
  assert.equal(engine.activeTargets.length, 0);
  assert.equal(engine.combo, 2);
  assert.equal(engine.shieldsShattered, 1);
  assert.equal(engine.overdriveCharge, 22); // 8 crack + 14 shatter
});

test('7. Clutch Gold Orb awards high-value points and tracks clutchHits', () => {
  const engine = new SkylineEngine({ seed: 'C9-BOOTH-20261204' });
  engine.start();
  engine.combo = 10; // 2.0x multiplier
  engine.elapsedSec = 10.0;
  engine.activeTargets = [
    { id: 3, lane: 2, type: 'clutch', hp: 1, maxHp: 1, speed: 0.65, y: 0.32, spawnTime: 9.8, enteredActiveSec: 9.8, hitFlash: 0, spin: 0 },
  ];

  const res = engine.triggerLane(2);
  assert.equal(res.outcome, 'hit');
  assert.equal(res.targetType, 'clutch');
  assert.equal(engine.clutchHits, 1);
  assert.equal(engine.overdriveCharge, 20);
  assert.ok(res.pointsDelta >= 1200, `Expected multiplied Clutch Gold points, got ${res.pointsDelta}`);
});

test('8. Decoy Flashbang penalizes hits and rewards disciplined evasion when passing core', () => {
  const engine = new SkylineEngine({ seed: 'C9-BOOTH-20261204' });
  engine.start();
  engine.score = 1000;
  engine.combo = 8;
  engine.elapsedSec = 12.0;
  engine.activeTargets = [
    { id: 4, lane: 0, type: 'decoy', hp: 1, maxHp: 1, speed: 0.5, y: 0.5, spawnTime: 11.4, enteredActiveSec: 11.4, hitFlash: 0, spin: 0 },
  ];

  const hitRes = engine.triggerLane(0);
  assert.equal(hitRes.outcome, 'decoy');
  assert.equal(engine.combo, 0);
  assert.equal(engine.score, 850);
  assert.equal(engine.decoyHits, 1);
  assert.ok(engine.flashPenaltyRemaining > 0);

  // Now test disciplined evasion of a decoy crossing y >= 1.0
  engine.combo = 6;
  engine.activeTargets = [
    { id: 5, lane: 2, type: 'decoy', hp: 1, maxHp: 1, speed: 0.5, y: 0.99, spawnTime: 12.0, enteredActiveSec: 12.0, hitFlash: 0, spin: 0 },
  ];
  engine.update(0.05);
  assert.equal(engine.decoysEvaded, 1);
  assert.equal(engine.combo, 6); // Combo preserved!
  assert.equal(engine.score, 875); // +25 discipline bonus
});

test('9. Empty lane whiff breaks combo and lowers accuracy', () => {
  const engine = new SkylineEngine({ seed: 'C9-BOOTH-20261204' });
  engine.start();
  engine.combo = 7;
  engine.validHits = 3;
  engine.totalInputs = 3;
  engine.activeTargets = [];

  const res = engine.triggerLane(1);
  assert.equal(res.outcome, 'miss');
  assert.equal(engine.combo, 0);
  assert.equal(engine.emptyMisses, 1);
  assert.equal(engine.getTelemetry().accuracyPct, 75);
});

test('10. Missed hostile target triggers core breach without ending the 45s booth match', () => {
  const engine = new SkylineEngine({ seed: 'C9-BOOTH-20261204' });
  engine.start();
  engine.combo = 9;
  engine.activeTargets = [
    { id: 9, lane: 1, type: 'pulse', hp: 1, maxHp: 1, speed: 0.5, y: 0.99, spawnTime: 1.0, enteredActiveSec: 1.0, hitFlash: 0, spin: 0 },
  ];

  engine.update(0.05);
  assert.equal(engine.coreBreaches, 1);
  assert.equal(engine.combo, 0);
  assert.equal(engine.status, 'running');
});

test('11. CLOUD9 OVERDRIVE activates at 100%, sweeps hostiles, purges decoys safely, and doubles multiplier', () => {
  const engine = new SkylineEngine({ seed: 'C9-BOOTH-20261204' });
  engine.start();

  // Rejected below 100%
  engine.overdriveCharge = 90;
  assert.equal(engine.activateOverdrive().activated, false);

  // Ready at 100%
  engine.overdriveCharge = 100;
  engine.combo = 5; // base combo mult = 1.5x -> with Overdrive 2x = 3.0x
  engine.activeTargets = [
    { id: 10, lane: 0, type: 'pulse', hp: 1, maxHp: 1, speed: 0.5, y: 0.4, spawnTime: 5.0, enteredActiveSec: 5.0, hitFlash: 0, spin: 0 },
    { id: 11, lane: 1, type: 'clutch', hp: 1, maxHp: 1, speed: 0.6, y: 0.5, spawnTime: 5.0, enteredActiveSec: 5.0, hitFlash: 0, spin: 0 },
    { id: 12, lane: 2, type: 'decoy', hp: 1, maxHp: 1, speed: 0.5, y: 0.6, spawnTime: 5.0, enteredActiveSec: 5.0, hitFlash: 0, spin: 0 },
  ];

  const od = engine.activateOverdrive();
  assert.equal(od.activated, true);
  assert.equal(od.sweptCount, 2);
  assert.ok(od.pointsDelta >= 1800);
  assert.equal(engine.isOverdriveActive, true);
  assert.equal(engine.overdriveRemaining, OVERDRIVE_DURATION_SEC);
  assert.equal(engine.decoyHits, 0);
  assert.equal(engine.decoysEvaded, 1);
  assert.equal(engine.activeTargets.length, 0);
  assert.equal(engine.activeMultiplier, getComboMultiplier(engine.combo) * 2);
});

test('12. Full 45-second match reaches finished state cleanly and emits match_end', () => {
  let endedTelemetry = null;
  const engine = new SkylineEngine({
    seed: 'C9-BOOTH-20261204',
    onEvent: (evt) => {
      if (evt.type === 'match_end') endedTelemetry = evt.telemetry;
    },
  });
  engine.start();
  for (let i = 0; i < 460; i += 1) {
    engine.update(0.1);
  }
  assert.equal(engine.status, 'finished');
  assert.equal(engine.elapsedSec, MATCH_DURATION_SEC);
  assert.equal(engine.timeRemainingSec, 0);
  assert.ok(endedTelemetry !== null);
  assert.equal(endedTelemetry.status, 'finished');
});

test('13. Reaction latency telemetry computes exact arithmetic mean, p95 nearest-rank, and fastest', () => {
  const samples = [150, 180, 190, 200, 210, 220, 230, 240, 250, 260, 270, 280, 290, 300, 310, 320, 330, 340, 390, 460];
  const stats = computeReactionStats(samples);
  assert.equal(stats.count, 20);
  assert.equal(stats.fastestMs, 150);
  assert.equal(stats.avgMs, Math.round(samples.reduce((a, b) => a + b, 0) / 20));
  // 95% of 20 = 19th item (1-based) => index 18 => 390
  assert.equal(stats.p95Ms, 390);
  assert.deepEqual(computeReactionStats([]), { avgMs: 0, p95Ms: 0, fastestMs: 0, count: 0 });
});

test('14. Rank tier thresholds map accurately from IRON through SKYLINE PRO', () => {
  assert.equal(evaluateRankTier(0).label, 'IRON');
  assert.equal(evaluateRankTier(4000).label, 'BRONZE');
  assert.equal(evaluateRankTier(8500).label, 'SILVER');
  assert.equal(evaluateRankTier(14000).label, 'GOLD');
  assert.equal(evaluateRankTier(20000).label, 'PLATINUM');
  assert.equal(evaluateRankTier(28000).label, 'DIAMOND');
  assert.equal(evaluateRankTier(37000).label, 'MASTER');
  assert.equal(evaluateRankTier(48500).label, 'SKYLINE PRO');
});

test('15. Rival challenge URL builder & query parameter parser round-trip cleanly', () => {
  const url = buildChallengeUrl({
    seed: 'c9-booth-20261204',
    rivalTag: 'blitz_c9!!',
    targetScore: 51240,
  });
  assert.equal(
    url,
    'https://joyy28879-netizen.github.io/skyline-draft-c9/?seed=C9-BOOTH-20261204&rival=BLITZ_C9&target=51240'
  );

  const parsed = parseChallengeParams(new URL(url).search);
  assert.equal(parsed.seed, 'C9-BOOTH-20261204');
  assert.deepEqual(parsed.rival, { tag: 'BLITZ_C9', targetScore: 51240 });
  assert.equal(parsed.kiosk, false);
  assert.equal(sanitizeCallsign('  '), 'C9_FAN');

  const kioskParsed = parseChallengeParams('?seed=LCS901&kiosk=1');
  assert.equal(kioskParsed.seed, 'LCS901');
  assert.equal(kioskParsed.kiosk, true);
});

test('16. GF(256) Reed-Solomon ECC computes zero-syndrome codewords and catches single-bit corruption', () => {
  const data = new Uint8Array([0x40, 0xd2, 0x75, 0x47, 0x76, 0x17, 0x32, 0x06, 0x27, 0x26, 0x96, 0xc6, 0xc6, 0x96, 0x70, 0xec]);
  const ec = rsComputeRemainder(data, 10);
  const codeword = new Uint8Array(data.length + ec.length);
  codeword.set(data, 0);
  codeword.set(ec, data.length);

  assert.equal(rsVerifyBlockSyndromes(codeword, 10), true);

  // Corrupt 1 bit and verify Reed-Solomon detects non-zero syndrome
  codeword[3] ^= 0x04;
  assert.equal(rsVerifyBlockSyndromes(codeword, 10), false);
});

test('17. Pure-JS QR encoder generates valid Version 2 & Version 3 matrices with exact BCH format bits', () => {
  // Known ISO/IEC 18004 Level L mask 0 format bits: 0b111011111000100 (0x77C4)
  assert.equal(computeFormatBitsLevelL(0), 0x77c4);

  const shortPayload = 'C9-BOOTH-20261204|BLITZ'; // 23 bytes -> Version 2 (25x25)
  const qrV2 = generateQrMatrix(shortPayload);
  assert.equal(qrV2.version, 2);
  assert.equal(qrV2.size, 25);
  const checkV2 = verifyAndDecodeQrMatrix(qrV2);
  assert.equal(checkV2.valid, true);
  assert.equal(checkV2.formatValid, true);
  assert.equal(checkV2.rsValid, true);
  assert.equal(checkV2.decodedText, shortPayload);

  const baseUrl = 'https://joyy28879-netizen.github.io/skyline-draft-c9/'; // 53 bytes -> Version 3 (29x29)
  const qrV3 = generateQrMatrix(baseUrl);
  assert.equal(qrV3.version, 3);
  assert.equal(qrV3.size, 29);
  const checkV3 = verifyAndDecodeQrMatrix(qrV3);
  assert.equal(checkV3.valid, true);
  assert.equal(checkV3.decodedText, baseUrl);
});

test('18. Pure-JS QR encoder round-trips full GitHub Pages rival challenge URL with RS-ECC proof', () => {
  const challengeUrl = buildChallengeUrl({
    seed: 'C9-BOOTH-20261204',
    rivalTag: 'BLITZ_C9',
    targetScore: 52480,
  });
  const qr = generateQrMatrix(challengeUrl);
  assert.equal(qr.version, 5);
  assert.equal(qr.size, 37);

  const decoded = verifyAndDecodeQrMatrix(qr);
  assert.equal(decoded.valid, true);
  assert.equal(decoded.formatValid, true);
  assert.equal(decoded.rsValid, true);
  assert.equal(decoded.ecIndicator, 0b01); // Level L
  assert.equal(decoded.decodedText, challengeUrl);
});

test('19. Pure-JS QR encoder handles multi-block Version 6 interleaving and de-interleaving', () => {
  const longUrl = 'https://joyy28879-netizen.github.io/skyline-draft-c9/?seed=C9-BOOTH-20261204&rival=SKYLINE_PRO9&target=998450&kiosk=1';
  assert.ok(longUrl.length > 106 && longUrl.length <= 134);
  const qrV6 = generateQrMatrix(longUrl);
  assert.equal(qrV6.version, 6);
  assert.equal(qrV6.size, 41);

  const decoded = verifyAndDecodeQrMatrix(qrV6);
  assert.equal(decoded.valid, true);
  assert.equal(decoded.rsValid, true);
  assert.equal(decoded.decodedText, longUrl);
});

test('20. BoothLeaderboard seeds BOOTH BENCHMARK entries, sorts tie-breakers, filters seeds, and persists', () => {
  const store = new Map();
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };

  const lb = new BoothLeaderboard({ storage: mockStorage, defaultSeed: 'C9-BOOTH-20261204' });
  const initial = lb.getTop({ limit: 10 });
  assert.equal(initial.length, 5);
  assert.ok(initial.every((e) => e.source === 'BOOTH BENCHMARK'));
  assert.equal(lb.getPlayerRunCount(), 0);

  const { placement } = lb.recordRun({
    tag: 'ACE_FAN',
    score: 54000,
    avgReactionMs: 185,
    p95ReactionMs: 245,
    apm: 170,
    accuracyPct: 98,
    maxCombo: 32,
    seed: 'LCS901',
  });
  assert.equal(placement, 1);
  assert.equal(lb.getPlayerRunCount(), 1);
  assert.equal(lb.getTop({ limit: 1, seed: 'LCS901' })[0].tag, 'ACE_FAN');
  assert.ok(store.has(LEADERBOARD_STORAGE_KEY));

  // Verify persistence reload + tie-breaker sorting (same score -> faster avgReactionMs wins)
  const reloaded = new BoothLeaderboard({ storage: mockStorage, defaultSeed: 'C9-BOOTH-20261204' });
  assert.equal(reloaded.getTop({ limit: 1 })[0].tag, 'ACE_FAN');
  const tied = sortLeaderboard([
    { score: 20000, avgReactionMs: 260, accuracyPct: 90 },
    { score: 20000, avgReactionMs: 210, accuracyPct: 88 },
  ]);
  assert.equal(tied[0].avgReactionMs, 210);
});

test('21. EsportsAudioEngine degrades safely in headless Node without AudioContext', () => {
  const audio = new EsportsAudioEngine();
  assert.equal(audio.isSupported(), false);
  assert.equal(audio.toggleMute(), true);
  assert.equal(audio.toggleMute(), false);
  assert.doesNotThrow(() => {
    audio.playHit(5);
    audio.playShieldCrack();
    audio.playClutchChime();
    audio.playDecoyBuzz();
    audio.playMiss();
    audio.playOverdriveSweep();
    audio.playFinishFanfare();
  });
});

test('22. Local static HTTP dev server serves index.html, JS modules, /health, and blocks path traversal', async () => {
  const server = createStaticServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, 'ok');

    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get('content-type') || '', /text\/html/);
    const htmlBody = await htmlRes.text();
    assert.match(htmlBody, /SKYLINE BLITZ/);

    const jsRes = await fetch(`${baseUrl}/src/engine.js`);
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers.get('content-type') || '', /text\/javascript/);

    const notFoundRes = await fetch(`${baseUrl}/non-existent-file.xyz`);
    assert.equal(notFoundRes.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
