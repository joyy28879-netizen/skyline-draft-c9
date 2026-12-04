/**
 * High-FPS HTML5 Canvas 2D Esports Arena Renderer & Scouting Card PNG Exporter.
 * 100% original geometric vector & canvas artwork (zero external images, zero ripped IP).
 */

import { generateQrMatrix } from './qr_code.js';

const LANE_KEYS = [
  { key: 'A', alt: '1', label: 'LANE 1' },
  { key: 'S', alt: '2', label: 'LANE 2' },
  { key: 'D', alt: '3', label: 'LANE 3' },
];

export class ArenaRenderer {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 900;
    this.height = 520;
    this.dpr = 1;
    this.bgScroll = 0;
    this.resize();
  }

  resize() {
    if (!this.canvas || !this.ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(320, Math.round(rect.width || 900));
    const cssH = Math.max(280, Math.round(rect.height || 520));
    this.dpr = Math.min(2, globalThis.window?.devicePixelRatio || 1);
    this.width = cssW;
    this.height = cssH;
    this.canvas.width = Math.round(cssW * this.dpr);
    this.canvas.height = Math.round(cssH * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  /**
   * Maps a normalized lane index (0..2) and vertical progress (0..1) into canvas pixel coordinates.
   * Uses subtle arena lane geometry with generous hit readability.
   */
  getLaneGeometry() {
    const padX = Math.max(24, this.width * 0.055);
    const playW = this.width - padX * 2;
    const laneW = playW / 3;
    const topY = 44;
    const coreY = this.height - 54;
    const interceptY = topY + (coreY - topY) * 0.82;
    return { padX, playW, laneW, topY, coreY, interceptY };
  }

  laneToX(lane, geom) {
    return geom.padX + geom.laneW * (lane + 0.5);
  }

  yToPx(normY, geom) {
    return geom.topY + normY * (geom.coreY - geom.topY);
  }

  /**
   * Maps a client pointer coordinate on the canvas to { lane, normY }.
   * @param {number} clientX
   * @param {number} clientY
   */
  pointerToArena(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const geom = this.getLaneGeometry();
    const rawLane = Math.floor((x - geom.padX) / geom.laneW);
    const lane = Math.max(0, Math.min(2, rawLane));
    const normY = (y - geom.topY) / Math.max(1, geom.coreY - geom.topY);
    return { lane, normY: Math.max(0, Math.min(1, normY)) };
  }

  /**
   * Renders a full arena frame from engine state.
   * @param {import('./engine.js').SkylineEngine} engine
   * @param {number} dtSec
   */
  render(engine, dtSec = 0.016) {
    const ctx = this.ctx;
    if (!ctx) return;

    const w = this.width;
    const h = this.height;
    const geom = this.getLaneGeometry();
    const overdrive = engine.isOverdriveActive;
    const scrollSpeed = engine.status === 'running' ? (overdrive ? 0.5 : 1.15) : 0.35;
    this.bgScroll = (this.bgScroll + dtSec * scrollSpeed * 42) % 44;

    ctx.save();

    // Subtle capped screen shake on heavy impact / overdrive
    if (engine.screenShake > 0) {
      const mag = engine.screenShake * 6.5;
      const sx = Math.sin(engine.elapsedSec * 90) * mag;
      const sy = Math.cos(engine.elapsedSec * 110) * mag * 0.7;
      ctx.translate(sx, sy);
    }

    // 1. Arena Midnight Backdrop & Sky Glow
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, overdrive ? '#061c33' : '#050b17');
    bgGrad.addColorStop(0.55, overdrive ? '#08182d' : '#071122');
    bgGrad.addColorStop(1, '#040811');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(-16, -16, w + 32, h + 32);

    const horizonGlow = ctx.createRadialGradient(w * 0.5, 20, 10, w * 0.5, 60, w * 0.55);
    horizonGlow.addColorStop(0, overdrive ? 'rgba(56, 189, 248, 0.34)' : 'rgba(0, 174, 239, 0.22)');
    horizonGlow.addColorStop(1, 'rgba(0, 174, 239, 0)');
    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, 0, w, h * 0.6);

    // 2. Original Geometric Skyline Arena Watermark Crest
    this._drawArenaEmblem(ctx, w * 0.5, geom.topY + (geom.coreY - geom.topY) * 0.44, overdrive);

    // 3. Tactical 3-Lane Highway + Scrolling Grid
    this._drawLanes(ctx, geom, engine, overdrive);

    // 4. Intercept Radar Line & Cloud9 Core Shield Bar
    this._drawCoreBar(ctx, geom, engine, overdrive);

    // 5. Overdrive Sweeping Shockwave Beam
    if (engine.shockwaveProgress >= 0 && engine.shockwaveProgress <= 1.1) {
      const sweepY = geom.coreY - engine.shockwaveProgress * (geom.coreY - geom.topY + 40);
      const waveGrad = ctx.createLinearGradient(0, sweepY - 36, 0, sweepY + 36);
      waveGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      waveGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.72)');
      waveGrad.addColorStop(1, 'rgba(0, 174, 239, 0)');
      ctx.fillStyle = waveGrad;
      ctx.fillRect(geom.padX, sweepY - 36, geom.playW, 72);

      ctx.strokeStyle = '#E0F7FF';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(geom.padX, sweepY);
      ctx.lineTo(geom.padX + geom.playW, sweepY);
      ctx.stroke();
    }

    // 6. Expanding Hit Pulse Rings
    for (const ring of engine.pulseRings) {
      const cx = this.laneToX(ring.lane, geom);
      const cy = this.yToPx(ring.y, geom);
      const r = (18 + ring.progress * 56) * ring.scale;
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - ring.progress) * 0.85);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 3 * (1 - ring.progress * 0.6);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 7. Active Targets (or Ambient Attract Targets on Ready Screen)
    const targets = engine.status === 'ready' ? this._getAttractTargets() : engine.activeTargets;
    for (const target of targets) {
      const cx = this.laneToX(target.lane, geom);
      const cy = this.yToPx(target.y, geom);
      this._drawTarget(ctx, target, cx, cy, overdrive);
    }

    // 8. Combat Burst Particles
    for (const p of engine.particles) {
      const cx = this.laneToX(p.lane, geom) + p.xOffset * geom.laneW;
      const cy = this.yToPx(p.y, geom);
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 9. Floating Combat Callouts (crisp dark halo + neon fill for peak readability)
    for (const ft of engine.floatingTexts) {
      const cx = this.laneToX(ft.lane, geom);
      const cy = this.yToPx(ft.y, geom);
      const alpha = Math.min(1, ft.life / (ft.maxLife * 0.5));
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `900 ${ft.size}px "Inter", system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(4, 9, 20, 0.94)';
      ctx.lineWidth = 4.5;
      ctx.strokeText(ft.text, cx, cy);
      ctx.fillStyle = ft.color;
      ctx.shadowColor = ft.color;
      ctx.shadowBlur = 12;
      ctx.fillText(ft.text, cx, cy);
      ctx.restore();
    }

    // 10. Top Arena Phase Pill & Overdrive Active Banner
    this._drawArenaTopOverlay(ctx, w, geom, engine);

    // 11. Overdrive Perimeter Chromatic Glow
    if (overdrive) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = 4;
      ctx.shadowColor = '#38BDF8';
      ctx.shadowBlur = 20;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.restore();
    }

    // 12. Decoy Flashbang Penalty Vignette
    if (engine.flashPenaltyRemaining > 0) {
      const intensity = Math.min(0.45, engine.flashPenaltyRemaining * 0.9);
      const flashGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.12, w * 0.5, h * 0.5, w * 0.65);
      flashGrad.addColorStop(0, `rgba(244, 63, 94, ${intensity * 0.35})`);
      flashGrad.addColorStop(1, `rgba(244, 63, 94, ${intensity})`);
      ctx.fillStyle = flashGrad;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  _getAttractTargets() {
    const t = (this.bgScroll / 44);
    return [
      { lane: 0, type: 'pulse', hp: 1, maxHp: 1, y: 0.25 + t * 0.08, spin: t * 3, hitFlash: 0 },
      { lane: 1, type: 'aegis', hp: 2, maxHp: 2, y: 0.48 + t * 0.06, spin: t * 4, hitFlash: 0 },
      { lane: 2, type: 'clutch', hp: 1, maxHp: 1, y: 0.34 + t * 0.1, spin: t * 5, hitFlash: 0 },
    ];
  }

  _drawArenaEmblem(ctx, cx, cy, overdrive) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = overdrive ? 0.16 : 0.075;
    ctx.strokeStyle = overdrive ? '#38BDF8' : '#00AEEF';
    ctx.lineWidth = 3;

    // 100% original geometric wing/cloud-triad polygon crest
    for (let i = 0; i < 3; i += 1) {
      const angle = (i * Math.PI * 2) / 3 - Math.PI / 2;
      const rx = Math.cos(angle) * 44;
      const ry = Math.sin(angle) * 44;
      ctx.beginPath();
      ctx.arc(rx, ry, 34, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _drawLanes(ctx, geom, engine, overdrive) {
    const { padX, playW, laneW, topY, coreY, interceptY } = geom;

    // Lane backgrounds & subtle vertical tracks
    for (let lane = 0; lane < 3; lane += 1) {
      const lx = padX + lane * laneW;
      const laneGrad = ctx.createLinearGradient(lx, topY, lx, coreY);
      laneGrad.addColorStop(0, 'rgba(15, 29, 54, 0.24)');
      laneGrad.addColorStop(0.85, 'rgba(10, 22, 43, 0.56)');
      laneGrad.addColorStop(1, 'rgba(0, 174, 239, 0.14)');
      ctx.fillStyle = laneGrad;
      ctx.fillRect(lx + 4, topY, laneW - 8, coreY - topY);

      // Lane hit flash beam
      if (engine.laneFlash[lane] > 0) {
        ctx.save();
        ctx.globalAlpha = engine.laneFlash[lane] * 0.28;
        ctx.fillStyle = engine.laneFlashColor[lane];
        ctx.fillRect(lx + 4, topY, laneW - 8, coreY - topY);
        ctx.restore();
      }

      // Center guide beam
      const cx = lx + laneW * 0.5;
      ctx.strokeStyle = overdrive ? 'rgba(56, 189, 248, 0.18)' : 'rgba(0, 174, 239, 0.1)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 10]);
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx, coreY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Scrolling horizontal radar gridlines
    ctx.strokeStyle = overdrive ? 'rgba(56, 189, 248, 0.15)' : 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let y = topY + this.bgScroll; y < coreY; y += 44) {
      ctx.beginPath();
      ctx.moveTo(padX + 4, y);
      ctx.lineTo(padX + playW - 4, y);
      ctx.stroke();
    }

    // Crisp luminous lane dividers
    ctx.strokeStyle = overdrive ? 'rgba(56, 189, 248, 0.5)' : 'rgba(0, 174, 239, 0.28)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= 3; i += 1) {
      const x = padX + i * laneW;
      ctx.beginPath();
      ctx.moveTo(x, topY);
      ctx.lineTo(x, coreY);
      ctx.stroke();
    }

    // Intercept Sweet-Spot Radar Line
    ctx.save();
    ctx.strokeStyle = overdrive ? 'rgba(56, 189, 248, 0.55)' : 'rgba(0, 174, 239, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(padX + 4, interceptY);
    ctx.lineTo(padX + playW - 4, interceptY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
    ctx.font = '700 9px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('SNAP INTERCEPT ZONE', padX + playW - 10, interceptY - 6);
    ctx.restore();
  }

  _drawCoreBar(ctx, geom, engine, overdrive) {
    const { padX, playW, laneW, coreY } = geom;

    // Glowing Cloud9 Core Defense Rail
    ctx.save();
    ctx.strokeStyle = overdrive ? '#38BDF8' : '#00AEEF';
    ctx.lineWidth = 3;
    ctx.shadowColor = overdrive ? '#38BDF8' : '#00AEEF';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(padX, coreY);
    ctx.lineTo(padX + playW, coreY);
    ctx.stroke();
    ctx.restore();

    // Per-lane interactive Core Pad & Keycap
    for (let lane = 0; lane < 3; lane += 1) {
      const cx = this.laneToX(lane, geom);
      const padW = Math.min(136, laneW - 26);
      const padH = 34;
      const px = cx - padW / 2;
      const py = coreY + 10;
      const flash = engine.laneFlash[lane];

      ctx.save();
      ctx.fillStyle = flash > 0.05 ? 'rgba(0, 174, 239, 0.32)' : 'rgba(15, 29, 54, 0.9)';
      ctx.strokeStyle = flash > 0.05 ? '#38BDF8' : 'rgba(0, 174, 239, 0.45)';
      ctx.lineWidth = flash > 0.05 ? 2 : 1.2;
      this._roundRect(ctx, px, py, padW, padH, 8);
      ctx.fill();
      ctx.stroke();

      // Key badge
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '800 13px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`[${LANE_KEYS[lane].key} / ${LANE_KEYS[lane].alt}]  ${LANE_KEYS[lane].label}`, cx, py + padH / 2 + 0.5);
      ctx.restore();
    }
  }

  _drawTarget(ctx, target, cx, cy, overdrive) {
    ctx.save();
    ctx.translate(cx, cy);

    // Subtle motion speed trail
    const trailLen = target.type === 'clutch' ? 54 : 34;
    const trailColor = target.type === 'pulse'
      ? 'rgba(0, 174, 239, 0.38)'
      : target.type === 'aegis'
        ? 'rgba(56, 189, 248, 0.35)'
        : target.type === 'clutch'
          ? 'rgba(245, 158, 11, 0.48)'
          : 'rgba(244, 63, 94, 0.36)';
    const trailGrad = ctx.createLinearGradient(0, -trailLen, 0, 0);
    trailGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    trailGrad.addColorStop(1, trailColor);
    ctx.fillStyle = trailGrad;
    ctx.fillRect(-10, -trailLen, 20, trailLen);

    if (target.type === 'pulse') {
      // 1. PULSE DRONE — Electric Sky-Blue Hexagonal Interceptor
      ctx.shadowColor = '#00AEEF';
      ctx.shadowBlur = overdrive ? 22 : 15;
      ctx.fillStyle = '#07223d';
      ctx.strokeStyle = '#00AEEF';
      ctx.lineWidth = 3;
      this._polygon(ctx, 6, 22, Math.PI / 6);
      ctx.fill();
      ctx.stroke();

      // Inner aerodynamic wing chevrons
      ctx.strokeStyle = '#E0F7FF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-11, -3);
      ctx.lineTo(0, 7);
      ctx.lineTo(11, -3);
      ctx.stroke();

      // Glowing white-sky energy core
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(0, -4, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (target.type === 'aegis') {
      // 2. AEGIS SHIELD CORE — Dual-Hit Armored Octagon + Rotating Shield Arcs
      const cracked = target.hp < target.maxHp;
      ctx.shadowColor = '#38BDF8';
      ctx.shadowBlur = cracked ? 24 : 18;

      // Outer rotating shield ring (intact = 3 heavy arcs; cracked = fractured dashes)
      ctx.save();
      ctx.rotate(target.spin * (cracked ? 1.8 : 0.8));
      ctx.strokeStyle = cracked ? '#BAE6FD' : '#38BDF8';
      ctx.lineWidth = cracked ? 2.5 : 4;
      const segments = cracked ? 2 : 3;
      for (let i = 0; i < segments; i += 1) {
        const start = (i * Math.PI * 2) / segments;
        ctx.beginPath();
        ctx.arc(0, 0, 29, start + 0.15, start + (cracked ? 0.9 : 1.55));
        ctx.stroke();
      }
      ctx.restore();

      // Inner armored octagon
      const isFlashing = target.hitFlash > 0.1;
      ctx.fillStyle = isFlashing ? '#E0F7FF' : (cracked ? '#0c4a6e' : '#082f49');
      ctx.strokeStyle = cracked ? '#F8FAFC' : '#38BDF8';
      ctx.lineWidth = 2.5;
      this._polygon(ctx, 8, 20, Math.PI / 8);
      ctx.fill();
      ctx.stroke();

      // HP shield pips (high contrast against flash or dark core)
      ctx.fillStyle = isFlashing ? '#050a14' : '#F8FAFC';
      ctx.font = '900 11px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cracked ? '1 HP' : '2×', 0, 0.5);
    } else if (target.type === 'clutch') {
      // 3. CLUTCH GOLD ORB — High-Speed Radiant Gold Diamond Star
      ctx.shadowColor = '#F59E0B';
      ctx.shadowBlur = 24;

      // Tilted orbital ring
      ctx.save();
      ctx.rotate(target.spin * 1.4);
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 26, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Golden diamond star
      const goldGrad = ctx.createRadialGradient(-4, -4, 2, 0, 0, 21);
      goldGrad.addColorStop(0, '#FEF3C7');
      goldGrad.addColorStop(0.55, '#F59E0B');
      goldGrad.addColorStop(1, '#B45309');
      ctx.fillStyle = goldGrad;
      ctx.strokeStyle = '#FEF3C7';
      ctx.lineWidth = 2;
      this._diamond(ctx, 20);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#050a14';
      ctx.font = '900 10px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('500', 0, 0.5);
    } else if (target.type === 'decoy') {
      // 4. DECOY FLASHBANG — Crimson Hazard X (DO NOT HIT!)
      ctx.shadowColor = '#F43F5E';
      ctx.shadowBlur = 20;

      // Pulsing danger ring
      const pulseR = 26 + Math.sin(target.spin * 4) * 3;
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Crimson octagon body
      ctx.fillStyle = '#2d0713';
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 3;
      this._polygon(ctx, 8, 20, Math.PI / 8);
      ctx.fill();
      ctx.stroke();

      // Bold X hazard icon
      ctx.strokeStyle = '#FFE4E6';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-8, -8);
      ctx.lineTo(8, 8);
      ctx.moveTo(8, -8);
      ctx.lineTo(-8, 8);
      ctx.stroke();

      // Micro AVOID tag with crisp spacing below pulsing danger ring
      ctx.fillStyle = '#FDA4AF';
      ctx.font = '800 8.5px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('AVOID', 0, 39);
    }

    ctx.restore();
  }

  _drawArenaTopOverlay(ctx, w, geom, engine) {
    // Left pill: Current Phase
    const phase = engine.currentPhase;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 19, 36, 0.86)';
    ctx.strokeStyle = 'rgba(0, 174, 239, 0.35)';
    ctx.lineWidth = 1;
    this._roundRect(ctx, geom.padX, 10, 214, 24, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#38BDF8';
    ctx.font = '700 10.5px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(phase.name, geom.padX + 10, 22.5);

    // Center Overdrive Active Banner
    if (engine.isOverdriveActive) {
      const bw = 310;
      const bx = w / 2 - bw / 2;
      ctx.fillStyle = 'rgba(6, 36, 66, 0.94)';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#38BDF8';
      ctx.shadowBlur = 16;
      this._roundRect(ctx, bx, 7, bw, 30, 8);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '900 12px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `⚡ CLOUD9 OVERDRIVE  2× SCORE  •  ${engine.overdriveRemaining.toFixed(1)}s`,
        w / 2,
        22.5
      );
    }

    // Right pill: Active Multiplier
    const mult = engine.activeMultiplier;
    const multLabel = `MULTIPLIER  ${mult.toFixed(1)}×`;
    const mw = 136;
    const mx = geom.padX + geom.playW - mw;
    ctx.fillStyle = engine.isOverdriveActive ? 'rgba(56, 189, 248, 0.24)' : 'rgba(10, 19, 36, 0.86)';
    ctx.strokeStyle = mult >= 2.5 ? '#F59E0B' : 'rgba(0, 174, 239, 0.35)';
    ctx.lineWidth = 1;
    this._roundRect(ctx, mx, 10, mw, 24, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = mult >= 2.5 ? '#F59E0B' : '#F8FAFC';
    ctx.font = '800 10.5px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(multLabel, mx + mw / 2, 22.5);

    ctx.restore();
  }

  _polygon(ctx, sides, radius, rot = 0) {
    ctx.beginPath();
    for (let i = 0; i < sides; i += 1) {
      const a = rot + (i * Math.PI * 2) / sides;
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  _diamond(ctx, r) {
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.88, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.88, 0);
    ctx.closePath();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}

/**
 * Generates a downloadable 960×540 Cloud9 Booth Pro Scouting Card PNG (data URL)
 * complete with player rank crest, telemetry metrics, seed, and scannable challenge QR code.
 *
 * @param {{
 *   telemetry: any,
 *   callsign: string,
 *   challengeUrl: string,
 *   rival?: { tag: string, targetScore: number } | null
 * }} opts
 * @returns {string} PNG Data URL
 */
export function renderScoutingCardDataUrl({ telemetry, callsign, challengeUrl, rival = null }) {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, 960, 540);
  grad.addColorStop(0, '#050b17');
  grad.addColorStop(0.6, '#0a1830');
  grad.addColorStop(1, '#040912');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 540);

  // Accent sky glow
  const glow = ctx.createRadialGradient(220, 120, 20, 220, 120, 420);
  glow.addColorStop(0, 'rgba(0, 174, 239, 0.25)');
  glow.addColorStop(1, 'rgba(0, 174, 239, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 960, 540);

  // Outer esports frame
  ctx.strokeStyle = '#00AEEF';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, 924, 504);

  // Header strip
  ctx.fillStyle = '#00AEEF';
  ctx.font = '800 14px "Inter", system-ui, sans-serif';
  ctx.fillText('SKYLINE BLITZ  •  CLOUD9 BOOTH REFLEX ARENA  •  PRO SCOUTING CARD', 44, 58);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '900 44px "Inter", system-ui, sans-serif';
  ctx.fillText(callsign, 44, 114);

  // Rank Badge
  ctx.fillStyle = telemetry.rank.color;
  ctx.font = '900 22px "Inter", system-ui, sans-serif';
  ctx.fillText(`RANK: ${telemetry.rank.label}`, 44, 152);

  // Seed & Rival line
  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 15px "Inter", system-ui, sans-serif';
  const rivalNote = rival && rival.targetScore > 0
    ? `  |  VS ${rival.tag} (${telemetry.score >= rival.targetScore ? 'VICTORY' : 'CHALLENGE'} ${rival.targetScore.toLocaleString()})`
    : '';
  ctx.fillText(`BOOTH SEED: #${telemetry.seed}${rivalNote}`, 44, 182);

  // Hero Score Block
  ctx.fillStyle = 'rgba(15, 29, 54, 0.92)';
  ctx.strokeStyle = 'rgba(0, 174, 239, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.fillRect(44, 206, 560, 92);
  ctx.strokeRect(44, 206, 560, 92);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 13px "Inter", system-ui, sans-serif';
  ctx.fillText('FINAL TOURNAMENT SCORE', 64, 232);

  ctx.fillStyle = '#38BDF8';
  ctx.font = '900 48px "Inter", system-ui, sans-serif';
  ctx.fillText(telemetry.score.toLocaleString(), 64, 282);

  // 2x3 Telemetry Grid
  const stats = [
    ['AVG REACTION', `${telemetry.avgReactionMs} ms`],
    ['P95 REACTION', `${telemetry.p95ReactionMs} ms`],
    ['PEAK APM', `${telemetry.apm}`],
    ['ACCURACY', `${telemetry.accuracyPct}%`],
    ['MAX COMBO', `${telemetry.maxCombo}×`],
    ['OVERDRIVES', `${telemetry.overdriveActivations}`],
  ];
  stats.forEach(([label, val], idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const x = 44 + col * 190;
    const y = 318 + row * 92;
    ctx.fillStyle = 'rgba(10, 22, 42, 0.92)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.fillRect(x, y, 178, 78);
    ctx.strokeRect(x, y, 178, 78);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 11px "Inter", system-ui, sans-serif';
    ctx.fillText(label, x + 14, y + 26);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 26px "Inter", system-ui, sans-serif';
    ctx.fillText(val, x + 14, y + 60);
  });

  // Right QR Challenge Box
  ctx.fillStyle = 'rgba(10, 22, 42, 0.95)';
  ctx.strokeStyle = '#00AEEF';
  ctx.lineWidth = 2;
  ctx.fillRect(640, 88, 276, 400);
  ctx.strokeRect(640, 88, 276, 400);

  ctx.fillStyle = '#38BDF8';
  ctx.font = '800 14px "Inter", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SCAN TO BEAT THIS SEED', 778, 120);

  // Draw real QR code with crisp quiet zone
  const qr = generateQrMatrix(challengeUrl);
  const qrBoxSize = 224;
  const qrX = 778 - qrBoxSize / 2;
  const qrY = 138;
  const quiet = 4;
  const totalMods = qr.size + quiet * 2;
  const cell = Math.floor(qrBoxSize / totalMods);
  const drawn = cell * totalMods;
  const pad = Math.floor((qrBoxSize - drawn) / 2);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(qrX, qrY, qrBoxSize, qrBoxSize);
  ctx.fillStyle = '#050a14';
  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (qr.matrix[r][c] === 1) {
        ctx.fillRect(qrX + pad + (c + quiet) * cell, qrY + pad + (r + quiet) * cell, cell, cell);
      }
    }
  }

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 13px "Inter", system-ui, sans-serif';
  ctx.fillText(`TARGET TO BEAT: ${telemetry.score.toLocaleString()}`, 778, 396);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 11px "Inter", system-ui, sans-serif';
  ctx.fillText('Cloud9 × JetBrains Hackathon 2026', 778, 434);
  ctx.fillText('joyy28879-netizen.github.io/skyline-draft-c9', 778, 456);
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}
